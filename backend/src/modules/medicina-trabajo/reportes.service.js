/**
 * Todos los reportes devuelven la misma forma: título, datos de cabecera y secciones con columnas y filas.
 * Así la pantalla, la impresión y el Excel son uno solo para los diez reportes.
 */
const ExcelJS = require('exceljs');
const c = require('./comun');
const { CONCLUSION, ESTADO_CIVIL } = require('./campos');
const { TIPOS_REGISTRO } = require('./registros.service');
const { medicosQueAtienden } = require('./turnos.service');
const { listado } = require('./informes.service');
const { prisma, dia, nombreDe, fechaCorta } = c;

const CITAS = ['PRE', 'POST', 'CONTROL'];
const TIPO_REPORTE = { PRE: 'Pre-Ocupacional', POST: 'Post-Ocupacional', CONTROL: 'Control Periódico' };
const tipoDe = (e) => TIPO_REPORTE[e.tipo] ?? c.tipoTexto(e);
const sexoDe = (e) => (e.sexo === 'F' ? 'Femenino' : 'Masculino');
const diagnosticoDe = (cert) => (cert?.diagnosticos ?? []).map((d) => [d.codigo, d.descripcion].filter(Boolean).join(' - ')).join('; ') || '—';
const periodo = ({ desde, hasta }) => (desde === hasta ? fechaCorta(desde) : `${fechaCorta(desde)} al ${fechaCorta(hasta)}`);
const enRango = ({ desde, hasta }) => ({ gte: c.aFecha(desde), lte: c.aFecha(hasta) });
/** El mismo rango para columnas con hora: el día empieza a las 04:00 UTC en Bolivia. */
const instantes = ({ desde, hasta }) => ({ gte: new Date(c.aFecha(desde).getTime() + 4 * 3600000), lt: new Date(c.aFecha(hasta).getTime() + 28 * 3600000) });
const porNombre = (x, y) => nombreDe(x).localeCompare(nombreDe(y), 'es');

function leerPeriodo(f) {
  const desde = c.leerFecha(f.desde, 'Desde');
  const hasta = f.hasta ? c.leerFecha(f.hasta, 'Hasta') : desde;
  if (hasta < desde) throw c.invalido('La fecha final no puede ser anterior a la inicial.');
  if (c.aFecha(hasta) - c.aFecha(desde) > 400 * 86400000) throw c.invalido('Elige un período de hasta 13 meses.');
  return { desde, hasta };
}

/** «Fichas 1-4, 7»: une los números seguidos. */
function rangoFichas(numeros) {
  const n = [...new Set(numeros)].sort((x, y) => x - y);
  const partes = [];
  for (let i = 0; i < n.length; i++) {
    const inicio = n[i];
    while (n[i + 1] === n[i] + 1) i++;
    partes.push(inicio === n[i] ? `${inicio}` : `${inicio}-${n[i]}`);
  }
  return `${n.length === 1 ? 'Ficha' : 'Fichas'} ${partes.join(', ')}`;
}

/** Bloqueos agrupados por médico, fecha y motivo. */
async function bloqueosDe(p, medicoId) {
  const filas = await prisma.mdtTurno.findMany({ where: { tipo: 'BLOQUEO', anulado: false, fecha: enRango(p), ...(medicoId ? { medicoId } : {}) }, orderBy: [{ medico: 'asc' }, { fecha: 'asc' }, { ficha: 'asc' }] });
  const grupos = new Map();
  for (const b of filas) {
    const clave = JSON.stringify([b.medico, dia(b.fecha), b.motivo]);
    grupos.set(clave, [...(grupos.get(clave) ?? []), b.ficha]);
  }
  return [...grupos].map(([clave, fichas]) => { const [medico, fecha, motivo] = JSON.parse(clave); return { medico, fecha: fechaCorta(fecha), motivo, fichas: rangoFichas(fichas), cantidad: fichas.length }; });
}

/** Atenciones de cada paciente una sola vez por día, aunque ocupe varias fichas. */
function unaPorDia(turnos) {
  const vistos = new Set();
  return turnos.filter((t) => { const clave = `${dia(t.fecha)}-${t.examenId}`; return t.examen && !vistos.has(clave) && vistos.add(clave); });
}

// ── Reportes ─────────────────────────────────────────────────────

async function informeDiario(f) {
  const p = leerPeriodo(f);
  const medicoId = c.leerId(f.medico, 'Selecciona el médico.');
  const medico = await prisma.medico.findFirst({ where: { id: medicoId }, include: { especialidad: true } });
  if (!medico) throw c.invalido('Selecciona el médico.');
  const nombre = [medico.apellidoPaterno, medico.apellidoMaterno, medico.nombre].filter(Boolean).join(' ');
  const [turnos, bloqueos, registros] = await Promise.all([
    prisma.mdtTurno.findMany({ where: { medicoId, fecha: enRango(p), anulado: false, completado: true, examenId: { not: null } }, include: { examen: { include: { certificado: true } } }, orderBy: [{ fecha: 'asc' }, { ficha: 'asc' }] }),
    bloqueosDe(p, medicoId), prisma.mdtRegistro.findMany({ where: { medicoId, fecha: enRango(p) }, orderBy: [{ fecha: 'asc' }, { id: 'asc' }] }),
  ]);
  const filas = unaPorDia(turnos).map(({ fecha, examen: e }, i) => [i + 1, fechaCorta(dia(fecha)), nombreDe(e), c.edadA(dia(e.fechaNacimiento), dia(fecha)), e.sexo, e.empresa, tipoDe(e), diagnosticoDe(e.certificado)]);
  return {
    titulo: 'INFORME DIARIO DE ACTIVIDADES', horizontal: true, firma: { nombre, cargo: medico.especialidad.nombre },
    datos: [['Fecha de atención', periodo(p)], ['Médico', nombre], ['Especialidad', medico.especialidad.nombre]],
    secciones: [
      { columnas: ['Nro.', 'Fecha', 'Paciente', 'Edad', 'Sexo', 'Empresa', 'Actividad realizada', 'Diagnóstico'], filas, vacio: 'Sin pacientes atendidos en el período seleccionado.', total: `Total de pacientes atendidos: ${filas.length}` },
      ...(bloqueos.length ? [{ titulo: 'Observaciones: fichas bloqueadas', columnas: ['Fichas', 'Fecha', 'Motivo del bloqueo'], filas: bloqueos.map((b) => [b.fichas, b.fecha, b.motivo]) }] : []),
      ...(registros.length ? [{ titulo: 'Registros administrativos', columnas: ['Fecha', 'Tipo', 'Nro. CIT', 'Referencia'], filas: registros.map((r) => [fechaCorta(dia(r.fecha)), TIPOS_REGISTRO[r.tipo], r.nroCit, r.referencia]) }] : []),
    ],
  };
}

async function mensual(f) {
  const p = leerPeriodo(f);
  const vigente = { anulado: false };
  const [pedidos, revisados, entregados, reprogramados, recibidos, bloqueos] = await Promise.all([
    prisma.mdtExamen.findMany({ where: { ...vigente, fechaSolicitud: enRango(p) } }),
    prisma.mdtExamen.findMany({ where: { ...vigente, tipo: { in: CITAS }, fechaRevision: enRango(p), ...c.REVISADO }, select: { tipo: true } }),
    prisma.mdtExamen.findMany({ where: { ...vigente, tipo: 'INCAP', fechaEntrega: enRango(p), entregadoA: { not: '' } }, select: { tipoSolicitud: true } }),
    prisma.mdtExamen.findMany({ where: { ...vigente, tipo: { in: CITAS }, reprogramado: true, modificadoEn: instantes(p) } }),
    prisma.mdtInforme.findMany({ where: { recibido: true, recibidoEn: instantes(p), examen: { is: { ...vigente, tipo: { in: CITAS } } } }, select: { clase: true } }),
    bloqueosDe(p),
  ]);
  const n = (lista, cumple) => lista.filter(cumple).length;
  const porArea = (titulo, texto, lista, campo) => ({
    titulo, columnas: ['Actividad', 'Cantidad'],
    filas: [['Preocupacional', 'PRE'], ['Postocupacional', 'POST']].flatMap(([nombre, tipo]) => [
      [`${texto} ${nombre}`, n(lista, (e) => e.tipo === tipo && e[campo])], [`${texto} ${nombre} — SIGEP`, n(lista, (e) => e.tipo === tipo && e[campo] && e.nroSigep)],
    ]).concat([[`${texto} Control Periódico de Salud`, n(lista, (e) => e.tipo === 'CONTROL' && e[campo])]]),
  });
  return {
    titulo: 'ESTADÍSTICO MENSUAL', datos: [['Período', periodo(p)]],
    secciones: [
      { titulo: 'Revisiones médicas', columnas: ['Actividad', 'Cantidad'], filas: [
        ['Revisión Médica Preocupacional', n(revisados, (e) => e.tipo === 'PRE')], ['Revisión Médica Postocupacional', n(revisados, (e) => e.tipo === 'POST')], ['Revisión Médica Control Periódico de Salud', n(revisados, (e) => e.tipo === 'CONTROL')],
        ['Revisión Médica Trámite de Invalidez', n(entregados, (e) => e.tipoSolicitud === 'INVALIDEZ')], ['Revisión Médica Evaluación del Puesto', n(entregados, (e) => e.tipoSolicitud === 'PUESTO')]] },
      porArea('Programación de laboratorio', 'Programación Lab.', pedidos, 'laboratorio'), porArea('Programación de rayos X', 'Programación Rayos X', pedidos, 'rayosX'),
      porArea('Reprogramación de laboratorio', 'Reprogramación Lab.', reprogramados, 'laboratorio'), porArea('Reprogramación de rayos X', 'Reprogramación Rayos X', reprogramados, 'rayosX'),
      { titulo: 'Registro de exámenes', columnas: ['Actividad', 'Cantidad'], filas: [
        ['Registro de Exámenes de Laboratorio', n(recibidos, (i) => i.clase === 'LAB')], ['Registro de Exámenes de Rayos X', n(recibidos, (i) => i.clase === 'RX')],
        ['Registro de Interconsultas (Control Periódico)', n(pedidos, (e) => e.tipo === 'CONTROL' && e.datos.interconsulta === true)],
        ['Registro Trámite de Invalidez', n(pedidos, (e) => e.tipoSolicitud === 'INVALIDEZ')], ['Registro Evaluación del Puesto de Trabajo', n(pedidos, (e) => e.tipoSolicitud === 'PUESTO')]] },
      ...(bloqueos.length ? [{ titulo: 'Bloqueos de fichas por médico', columnas: ['Médico', 'Fecha', 'Fichas', 'Motivo', 'Cantidad'], filas: bloqueos.map((b) => [b.medico, b.fecha, b.fichas, b.motivo, b.cantidad]) }] : []),
    ],
  };
}

async function porMedico(f) {
  const p = leerPeriodo(f);
  const [certificados, controles] = await Promise.all([
    prisma.mdtCertificado.findMany({ where: { fechaExamen: enRango(p), examen: { is: { tipo: { not: 'CONTROL' } } } }, include: { examen: true } }),
    prisma.mdtTurno.findMany({ where: { tipo: 'CONTROL', completado: true, anulado: false, derivado: false, fecha: enRango(p) }, include: { examen: true } }),
  ]);
  const atenciones = [...certificados.map((x) => ({ medico: x.medico, examen: x.examen, fecha: x.fechaExamen })), ...unaPorDia(controles).map((t) => ({ medico: t.medico, examen: t.examen, fecha: t.fecha }))]
    .sort((x, y) => porNombre(x.examen, y.examen));
  const medicos = [...new Set(atenciones.map((x) => x.medico))].sort((x, y) => x.localeCompare(y, 'es'));
  const tipos = ['PRE', 'POST', 'CONTROL', 'INCAP'];
  const cuenta = (medico, tipo) => atenciones.filter((x) => (!medico || x.medico === medico) && (!tipo || x.examen.tipo === tipo)).length;
  return {
    titulo: 'ESTADÍSTICO POR MÉDICO', datos: [['Período', periodo(p)]],
    secciones: [
      { titulo: 'Resumen', columnas: ['Médico', 'Pre', 'Post', 'Control', 'Incapacidad', 'Total'], filas: medicos.map((m) => [m, ...tipos.map((t) => cuenta(m, t)), cuenta(m)]), pie: ['TOTAL', ...tipos.map((t) => cuenta(null, t)), atenciones.length], vacio: 'No se encontraron atenciones en el período indicado.' },
      ...medicos.map((m) => ({ titulo: m, columnas: ['N°', 'Paciente', 'Actividad', 'Fecha'], filas: tipos.flatMap((t) => atenciones.filter((x) => x.medico === m && x.examen.tipo === t)).map((x, i) => [i + 1, nombreDe(x.examen), tipoDe(x.examen), fechaCorta(dia(x.fecha))]) })),
    ],
  };
}

const EDADES = [['18-19', 18, 19], ['20-39', 20, 39], ['40-49', 40, 49], ['50-59', 50, 59], ['≥60', 60, 200]];
const tramoDe = (e, fecha) => { const edad = c.edadA(dia(e.fechaNacimiento), dia(fecha)); return EDADES.findIndex(([, min, max]) => edad >= min && edad <= max); };

/** Fila de hombres y mujeres por grupo de edad. `personas`: pares [examen, fecha]. */
function filaPorEdad(etiquetas, personas) {
  const cuenta = EDADES.flatMap((_, i) => ['M', 'F'].map((sexo) => personas.filter(([e, fecha]) => e.sexo === sexo && tramoDe(e, fecha) === i).length));
  const suma = (inicio) => EDADES.reduce((s, _, i) => s + cuenta[i * 2 + inicio], 0);
  return [...etiquetas, ...cuenta, suma(0), suma(1), suma(0) + suma(1)];
}

async function asuss(f) {
  const p = leerPeriodo(f);
  const [revisados, entregados, derivados, incapacidades] = await Promise.all([
    prisma.mdtExamen.findMany({ where: { anulado: false, tipo: { in: CITAS }, fechaRevision: enRango(p), ...c.REVISADO }, include: { certificado: true } }),
    prisma.mdtExamen.findMany({ where: { anulado: false, tipo: 'INCAP', fechaEntrega: enRango(p), entregadoA: { not: '' } } }),
    // Trámites que pasaron a Registro administrativo: cuentan con la fecha de ese registro.
    prisma.mdtRegistro.findMany({ where: { fecha: enRango(p), turno: { is: { derivado: true, anulado: false, tipo: 'INCAP' } } }, include: { turno: { include: { examen: true } } } }),
    prisma.mdtExamen.findMany({ where: { anulado: false, tipo: 'INCAP', fechaRevision: enRango(p), certificado: { isNot: null } }, include: { certificado: true } }),
  ]);
  const deTipo = (tipo) => revisados.filter((e) => e.tipo === tipo).map((e) => [e, e.fechaRevision]);
  const incap = (solicitud) => {
    const lista = new Map(entregados.filter((e) => e.tipoSolicitud === solicitud).map((e) => [e.id, [e, e.fechaEntrega]]));
    for (const r of derivados) { const e = r.turno?.examen; if (e && !e.anulado && e.tipoSolicitud === solicitud && !lista.has(e.id)) lista.set(e.id, [e, r.fecha]); }
    return [...lista.values()];
  };
  const actividades = [['Exámenes Pre-Ocupacionales', deTipo('PRE')], ['Control Periódico de Salud Ocupacional', deTipo('CONTROL')], ['Exámenes Post-Ocupacionales', deTipo('POST')], ['Evaluación del Puesto de Trabajo', incap('PUESTO')], ['Evaluación de Incapacidades', incap('INVALIDEZ')], ['Formularios DAT recepcionados', []]];
  const todas = actividades.flatMap(([, personas]) => personas);
  const cie = new Map();
  for (const e of [...revisados.filter((x) => x.tipo !== 'CONTROL'), ...incapacidades]) {
    for (const d of e.certificado?.diagnosticos ?? []) {
      const clave = JSON.stringify([d.codigo || '—', d.descripcion]);
      cie.set(clave, [...(cie.get(clave) ?? []), [e, e.fechaRevision]]);
    }
  }
  const columnas = [...EDADES.flatMap(([texto]) => [`${texto} H`, `${texto} M`]), 'Total H', 'Total M', 'Total'];
  const menores = todas.filter(([e, fecha]) => tramoDe(e, fecha) < 0).length;
  return {
    titulo: 'REPORTE ASUSS', horizontal: true, datos: [['Período', periodo(p)]],
    nota: `H: hombres. M: mujeres.${menores ? ` No se cuentan ${menores} atenciones de menores de 18 años.` : ''} «Formularios DAT recepcionados» se llena a mano: el módulo no registra esos formularios.`,
    secciones: [
      { titulo: 'Actividades por grupo de edad y sexo', columnas: ['Actividad', ...columnas], filas: actividades.map(([nombre, personas]) => filaPorEdad([nombre], personas)), pie: filaPorEdad(['TOTAL'], todas) },
      { titulo: 'Diagnósticos CIE-10 más frecuentes', columnas: ['Código', 'Diagnóstico', ...columnas], vacio: 'Sin diagnósticos en el período.', filas: [...cie].map(([clave, personas]) => filaPorEdad(JSON.parse(clave), personas)).sort((x, y) => y[y.length - 1] - x[x.length - 1]).slice(0, 30) },
    ],
  };
}

async function porEmpresa(f) {
  const p = leerPeriodo(f);
  const empresa = await prisma.empresa.findUnique({ where: { id: c.leerId(f.empresa, 'Selecciona la empresa.') }, select: { id: true, razonSocial: true } });
  if (!empresa) throw c.invalido('Selecciona la empresa.');
  const tipo = Object.hasOwn(c.TIPOS, f.tipo ?? '') ? f.tipo : null;
  const filas = await prisma.mdtCertificado.findMany({ where: { fechaExamen: enRango(p), examen: { is: { empresaId: empresa.id, ...(tipo ? { tipo } : {}) } } }, include: { examen: { include: { signos: true } } } });
  filas.sort((x, y) => porNombre(x.examen, y.examen));
  return {
    titulo: 'ESTADÍSTICO POR EMPRESA', horizontal: true, datos: [['Empresa', empresa.razonSocial], ['Período', periodo(p)], ['Tipo', tipo ? c.TIPOS[tipo] : 'Todos los tipos']],
    secciones: [{
      columnas: ['N°', 'Tipo de examen', 'Paciente', 'Edad', 'Sexo', 'Estado civil', 'Cargo', 'Diagnóstico', 'Médico tratante'], vacio: 'No se encontraron atenciones para la empresa en el período indicado.', total: `Total de atenciones: ${filas.length}`,
      filas: filas.map((x, i) => {
        const e = x.examen;
        const civil = x.datos.estado_civil || e.signos?.estadoCivil;
        return [i + 1, tipoDe(e), nombreDe(e), c.edadA(dia(e.fechaNacimiento), dia(x.fechaExamen)), sexoDe(e), ESTADO_CIVIL.find(([k]) => k === civil)?.[1] ?? '—', x.datos.cargo || x.datos.ocupacion || '—', diagnosticoDe(x), x.medico];
      }),
    }],
  };
}

async function atenciones(f) {
  const p = leerPeriodo(f);
  const filas = await prisma.mdtExamen.findMany({ where: { fechaRevision: enRango(p), certificado: { isNot: null } } });
  filas.sort((x, y) => x.fechaRevision - y.fechaRevision || porNombre(x, y));
  return {
    titulo: 'REPORTE DE ATENCIONES', horizontal: true, datos: [['Período', periodo(p)]],
    secciones: [{ columnas: ['Nro.', 'Apellidos y nombres', 'Tel. interesado', 'Tel. encargado', 'Empresa', 'Actividad realizada', 'Fecha'], vacio: 'No se encontraron atenciones en el período indicado.', total: `Total de atenciones: ${filas.length}`,
      filas: filas.map((e, i) => [i + 1, nombreDe(e), e.telefono || '—', e.telefonoEncargado || '—', e.empresa, tipoDe(e), fechaCorta(dia(e.fechaRevision))]) }],
  };
}

async function afiliacion(f) {
  const examen = c.leerFecha(f.desde, 'Fecha de examen');
  const envio = c.leerFecha(f.hasta, 'Fecha de envío');
  if (envio < examen) throw c.invalido('La fecha de envío no puede ser anterior a la del examen.');
  const filas = await prisma.mdtCertificado.findMany({ where: { fechaExamen: c.aFecha(examen), examen: { is: { tipo: { in: ['PRE', 'POST'] } } } }, include: { examen: true } });
  filas.sort((x, y) => x.examen.tipo.localeCompare(y.examen.tipo) * -1 || porNombre(x.examen, y.examen));
  return {
    titulo: 'LISTADO DE CERTIFICADOS MÉDICOS ENTREGADOS A AFILIACIÓN', datos: [['Fecha de examen', fechaCorta(examen)], ['Fecha de envío', fechaCorta(envio)]],
    secciones: [{ columnas: ['N°', 'Nombre completo', 'Empresa', 'Médico', 'Actividad realizada'], vacio: 'Sin certificados para la fecha seleccionada.', total: `Total de certificados: ${filas.length}`,
      filas: filas.map((x, i) => [i + 1, nombreDe(x.examen), x.examen.empresa, x.medico, tipoDe(x.examen)]) }],
  };
}

/** Los que más se repiten, de mayor a menor. */
function masFrecuentes(claves, cuantos) {
  const cuenta = new Map();
  for (const k of claves) cuenta.set(k, (cuenta.get(k) ?? 0) + 1);
  return [...cuenta].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'es')).slice(0, cuantos);
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

async function estadisticas() {
  const [anio, mes] = c.hoyTexto().split('-').map(Number);
  const meses = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(anio, mes - 12 + i, 1)).toISOString().slice(0, 7));
  const examenes = await prisma.mdtExamen.findMany({ where: { anulado: false, fechaSolicitud: { gte: c.aFecha(`${meses[0]}-01`) } }, select: { tipo: true, fechaSolicitud: true, empresa: true, certificado: { select: { diagnosticos: true, conclusion: true } } } });
  const tipos = Object.keys(c.TIPOS);
  const cie = examenes.flatMap((e) => (e.certificado?.diagnosticos ?? []).map((d) => ({ texto: [d.codigo, d.descripcion].filter(Boolean).join(' - '), empresa: e.empresa })));
  const sinDatos = 'Todavía no hay datos.';
  return {
    titulo: 'ESTADÍSTICAS', datos: [['Período', 'Últimos 12 meses, por fecha de solicitud']],
    secciones: [
      { titulo: 'Trámites registrados por mes', barras: 5, columnas: ['Mes', 'Pre', 'Post', 'Control', 'Incapacidad', 'Total'], filas: meses.map((m) => {
        const suyos = examenes.filter((e) => dia(e.fechaSolicitud).startsWith(m));
        return [`${MESES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`, ...tipos.map((t) => suyos.filter((e) => e.tipo === t).length), suyos.length];
      }) },
      { titulo: 'Conclusión de los certificados', barras: 1, columnas: ['Conclusión', 'Cantidad'], filas: Object.entries(CONCLUSION).map(([k, texto]) => [texto, examenes.filter((e) => e.certificado?.conclusion === k).length]) },
      { titulo: 'Diez diagnósticos más frecuentes', barras: 1, columnas: ['Diagnóstico', 'Cantidad'], filas: masFrecuentes(cie.map((d) => d.texto), 10), vacio: sinDatos },
      { titulo: 'Diagnósticos más frecuentes por empresa', barras: 2, columnas: ['Empresa', 'Diagnóstico', 'Cantidad'], filas: masFrecuentes(cie.map((d) => JSON.stringify([d.empresa, d.texto])), 15).map(([k, n]) => [...JSON.parse(k), n]), vacio: sinDatos },
      { titulo: 'Diez empresas con más trámites', barras: 1, columnas: ['Empresa', 'Cantidad'], filas: masFrecuentes(examenes.map((e) => e.empresa), 10), vacio: sinDatos },
    ],
  };
}

/** Citas que caducaron sin que el paciente fuera atendido. */
async function depurados(f) {
  const hoy = c.hoyTexto();
  const rango = c.entre(f.desde, f.hasta);
  const filas = await prisma.mdtExamen.findMany({
    where: { anulado: false, tipo: Object.hasOwn(TIPO_REPORTE, f.tipo ?? '') ? f.tipo : { in: CITAS }, fechaCaducidad: { lt: c.aFecha(hoy) }, ...c.SIN_REVISAR, AND: [...c.buscarNombre(f.q), ...(rango ? [{ fechaCaducidad: rango }] : [])] },
    orderBy: [{ fechaCaducidad: 'desc' }, { id: 'desc' }], take: 2000,
  });
  return {
    titulo: 'EXÁMENES DEPURADOS', horizontal: true, datos: [['Caducidad', rango ? [f.desde && `desde ${fechaCorta(f.desde)}`, f.hasta && `hasta ${fechaCorta(f.hasta)}`].filter(Boolean).join(' ') : 'Todas las vencidas']],
    secciones: [{ columnas: ['N°', 'Tipo de examen', 'Paciente', 'Empresa', 'Programada', 'Caducidad', 'Días vencido'], vacio: 'No hay exámenes vencidos sin atender.', total: `Total de exámenes depurados: ${filas.length}`,
      filas: filas.map((e, i) => [i + 1, tipoDe(e), nombreDe(e), e.empresa, fechaCorta(dia(e.fechaProgramada)), fechaCorta(dia(e.fechaCaducidad)), Math.round((c.aFecha(hoy) - e.fechaCaducidad) / 86400000)]) }],
  };
}

const deArea = (area) => async (f) => { const p = leerPeriodo(f); return { datos: [['Período', periodo(p)]], horizontal: true, ...(await listado(area, p)) }; };

/** nombre → [función, permiso]. */
const REPORTES = {
  'informe-diario': [informeDiario, 'reportes'], mensual: [mensual, 'reportes'], medico: [porMedico, 'reportes'], asuss: [asuss, 'reportes'], empresa: [porEmpresa, 'reportes'],
  atenciones: [atenciones, 'reportes'], afiliacion: [afiliacion, 'reportes'], estadisticas: [estadisticas, 'reportes'], depurados: [depurados, 'programar'],
  laboratorio: [deArea('laboratorio'), 'laboratorio'], 'rayos-x': [deArea('rayos-x'), 'radiologia'],
};

async function generar(nombre, filtros, acceso) {
  if (!Object.hasOwn(REPORTES, nombre)) throw c.noExiste('El reporte no existe.');
  const [construir, permiso] = REPORTES[nombre];
  if (!acceso[permiso]) throw new c.ApiError(403, 'no_autorizado', 'Su función no permite ver este reporte.');
  const reporte = await construir(filtros);
  return { ...reporte, generado_por: acceso.usuario.nombre, generado_en: new Date() };
}

/** Una celda que empieza como fórmula se guarda como texto. */
const celda = (v) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

async function aExcel(r) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Reporte');
  hoja.addRow(['CAJA DE SALUD DE CAMINOS Y R.A. — UNIDAD DE MEDICINA DEL TRABAJO']).font = { bold: true };
  hoja.addRow([r.titulo]).font = { bold: true, size: 14 };
  for (const [k, v] of r.datos) hoja.addRow([`${k}: ${v}`]);
  hoja.addRow([`Generado por: ${r.generado_por}`]);
  const anchos = [];
  for (const s of r.secciones) {
    hoja.addRow([]);
    if (s.titulo) hoja.addRow([s.titulo]).font = { bold: true };
    hoja.addRow(s.columnas).eachCell((x) => { x.font = { bold: true, color: { argb: 'FFFFFFFF' } }; x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D315D' } }; });
    for (const fila of s.filas) hoja.addRow(fila.map(celda));
    if (s.pie) hoja.addRow(s.pie).font = { bold: true };
    if (!s.filas.length && s.vacio) hoja.addRow([s.vacio]);
    if (s.total) hoja.addRow([s.total]).font = { bold: true };
    for (const fila of [s.columnas, ...s.filas]) fila.forEach((v, i) => { anchos[i] = Math.max(anchos[i] ?? 8, String(v).length + 2); });
  }
  if (r.nota) { hoja.addRow([]); hoja.addRow([r.nota]); }
  anchos.forEach((ancho, i) => { hoja.getColumn(i + 1).width = Math.min(ancho, 50); });
  return Buffer.from(await libro.xlsx.writeBuffer());
}

const opciones = async () => ({ medicos: (await medicosQueAtienden()).map((m) => ({ id: m.id, nombre: m.nombre })) });

module.exports = { REPORTES, generar, aExcel, opciones, rangoFichas };
