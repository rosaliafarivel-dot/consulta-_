/** Informes de laboratorio, hemograma y rayos X, y su recepción en Medicina del Trabajo. */
const c = require('./comun');
const { seccionesDe, iniciales, leerCampos, PROYECCION } = require('./campos');
const { nombreDe: nombreMedico } = require('./catalogos.service');
const { prisma, dia, nombreDe } = c;

const CLASES = { LAB: 'informe de laboratorio', HEMO: 'hemograma', RX: 'informe de rayos X' };
/** Área → casilla del examen que lo pide, informe que se recibe e informes que debe entregar. */
const AREAS = { laboratorio: { pide: 'laboratorio', principal: 'LAB', clases: ['LAB', 'HEMO'] }, 'rayos-x': { pide: 'rayosX', principal: 'RX', clases: ['RX'] } };
const areaDe = (area) => { if (!Object.hasOwn(AREAS, area)) throw c.noExiste('El área no existe.'); return AREAS[area]; };
const claseDe = (clase) => { if (!Object.hasOwn(CLASES, clase)) throw c.noExiste('El tipo de informe no existe.'); return clase; };
const areaDeClase = (clase) => Object.values(AREAS).find((a) => a.clases.includes(clase));

const mapInforme = (i) => i && ({
  id: i.id, clase: i.clase, fecha_estudio: dia(i.fechaEstudio), codigo: i.codigo, datos: i.datos, informado_por: i.informadoPor,
  recibido: i.recibido, recibido_por: i.recibidoPor, recibido_en: i.recibidoEn, sin_informe: i.sinInforme,
});

const conInformes = (e) => ({
  ...c.mapPaciente(e), fecha_programada: dia(e.fechaProgramada),
  informes: Object.fromEntries(e.informes.map((i) => [i.clase, { fecha_estudio: dia(i.fechaEstudio), codigo: i.codigo, recibido: i.recibido, recibido_por: i.recibidoPor, recibido_en: i.recibidoEn, sin_informe: i.sinInforme }])),
});

function filtroPacientes(f) {
  const q = c.texto(f.q, 100);
  return [
    ...(q ? [{ OR: [{ AND: c.buscarNombre(q) }, { matricula: c.contiene(q) }, { nroRecibo: c.contiene(q) }, { informes: { some: { codigo: c.contiene(q) } } }] }] : []),
    ...(Object.hasOwn(c.TIPOS, f.tipo ?? '') ? [{ tipo: f.tipo }] : []),
  ];
}

/** Trabajo del área: lo que falta informar o lo ya concluido. */
async function listar(area, f = {}) {
  const { pide, clases } = areaDe(area);
  const rango = c.entre(f.desde, f.hasta);
  const hechos = clases.map((clase) => ({ informes: { some: { clase } } }));
  const where = {
    anulado: false, [pide]: true,
    AND: [...filtroPacientes(f), ...(f.estado === 'concluidos' ? hechos : [{ NOT: { AND: hechos } }]), ...(rango ? [f.estado === 'concluidos' ? { informes: { some: { clase: clases[0], fechaEstudio: rango } } } : { fechaProgramada: rango }] : [])],
  };
  const r = await c.paginar(prisma.mdtExamen, { where, include: { informes: true }, orderBy: f.estado === 'concluidos' ? { id: 'desc' } : [{ fechaProgramada: 'asc' }, { ficha: 'asc' }, { id: 'asc' }] }, f.pagina);
  return { ...r, filas: r.filas.map(conInformes) };
}

async function buscarExamen(id, clase) {
  const examen = await prisma.mdtExamen.findFirst({ where: { id: c.leerId(id) }, include: { informes: true } });
  if (!examen) throw c.noExiste('El examen no existe.');
  if (!examen[areaDeClase(clase).pide] && !examen.informes.some((i) => i.clase === clase)) throw c.conflicto('Este paciente no tiene pedido ese examen.');
  return examen;
}

/** El siguiente número del año: «N-año». */
async function siguienteCodigo() {
  const anio = c.hoyTexto().slice(0, 4);
  const usados = await prisma.mdtInforme.findMany({ where: { clase: { in: ['LAB', 'HEMO'] }, codigo: { endsWith: `-${anio}` } }, select: { codigo: true } });
  const numeros = usados.map((i) => /^(\d{1,9})-\d{4}$/.exec(i.codigo)).filter(Boolean).map((m) => Number(m[1]));
  return `${Math.max(0, ...numeros) + 1}-${anio}`;
}

async function radiologos() {
  const propios = await prisma.mdtMedico.findMany({ where: { activo: true, tipo: 'RADIOLOGO' } });
  const medicos = await prisma.medico.findMany({ where: { id: { in: propios.map((m) => m.medicoId) }, estado: 'activo' }, orderBy: { apellidoPaterno: 'asc' } });
  return medicos.map((m) => ({ id: m.id, nombre: nombreMedico(m) }));
}

async function obtener(id, clase) {
  claseDe(clase);
  const examen = await buscarExamen(id, clase);
  const informe = examen.informes.find((i) => i.clase === clase);
  const secciones = seccionesDe(clase, examen.sexo);
  // El hemograma lleva el mismo código que el informe del paciente.
  const codigo = clase === 'RX' ? '' : examen.informes.find((i) => i.clase !== 'RX' && i.codigo)?.codigo ?? await siguienteCodigo();
  return {
    paciente: c.mapPaciente(examen), secciones, radiologos: clase === 'RX' ? await radiologos() : [],
    informe: informe && !informe.sinInforme ? mapInforme(informe) : { id: null, clase, fecha_estudio: c.hoyTexto(), codigo, datos: iniciales(secciones), recibido: Boolean(informe?.recibido) },
  };
}

async function guardar(id, clase, cuerpo, autor) {
  claseDe(clase);
  const examen = await buscarExamen(id, clase);
  if (examen.anulado) throw c.conflicto('El trámite de este paciente fue anulado.');
  const fecha = c.leerFecha(cuerpo?.fecha_estudio, 'Fecha del estudio');
  if (fecha > c.hoyTexto()) throw c.invalido('Fecha del estudio: no puede ser posterior a hoy.');
  const datos = leerCampos(seccionesDe(clase, examen.sexo), cuerpo.datos);
  if (clase === 'HEMO' && !Object.values(datos).some(Boolean)) throw c.invalido('Escribe al menos un resultado del hemograma.');
  if (clase === 'RX') {
    const radiologo = cuerpo.datos?.radiologo_id ? (await radiologos()).find((m) => m.id === Number(cuerpo.datos.radiologo_id)) : null;
    if (cuerpo.datos?.radiologo_id && !radiologo) throw c.invalido('Selecciona un médico radiólogo de la lista.');
    Object.assign(datos, { radiologo_id: radiologo?.id ?? null, radiologo: radiologo?.nombre ?? '' });
  }
  const data = { fechaEstudio: c.aFecha(fecha), codigo: clase === 'RX' ? '' : c.mayusculas(cuerpo.codigo, 50), datos, informadoPor: autor.nombre };
  await prisma.$transaction(async (tx) => {
    const previo = await tx.mdtInforme.findFirst({ where: { examenId: examen.id, clase } });
    if (previo?.recibido) throw c.conflicto('Este informe ya fue recibido por Medicina del Trabajo y no se puede modificar.');
    if (previo) {
      const { count } = await tx.mdtInforme.updateMany({ where: { id: previo.id, recibido: false }, data });
      if (!count) throw c.conflicto('Este informe ya fue recibido por Medicina del Trabajo y no se puede modificar.');
    } else await tx.mdtInforme.create({ data: { ...data, examenId: examen.id, clase } });
    await c.auditar(tx, autor, 'informe_guardado', `${previo ? 'Corrigió' : 'Registró'} el ${CLASES[clase]} de ${nombreDe(examen)}.`);
  }, c.OPCIONES_TX).catch((err) => { throw err.code === 'P2002' ? c.conflicto('Otra persona acaba de registrar este informe. Vuelve a abrirlo.') : err; });
  return obtener(id, clase);
}

// ── Recepción ────────────────────────────────────────────────────

/** Por recibir: los que ya tienen informe, y los controles aunque no lo tengan. */
async function listarRecepcion(area, f = {}) {
  const { pide, principal } = areaDe(area);
  const recibido = { informes: { some: { clase: principal, recibido: true } } };
  const rango = c.entre(f.desde, f.hasta);
  const where = {
    anulado: false, [pide]: true,
    AND: [...filtroPacientes(f), ...(f.estado === 'recibidos'
      ? [recibido, ...(rango ? [{ informes: { some: { clase: principal, fechaEstudio: rango } } }] : [])]
      : [{ NOT: recibido }, { OR: [{ informes: { some: { clase: principal } } }, { tipo: 'CONTROL' }] }, ...(rango ? [{ fechaProgramada: rango }] : [])])],
  };
  const r = await c.paginar(prisma.mdtExamen, { where, include: { informes: true }, orderBy: { id: 'desc' } }, f.pagina);
  return { ...r, filas: r.filas.map(conInformes) };
}

async function recibir(area, id, autor) {
  const { principal } = areaDe(area);
  const examen = await buscarExamen(id, principal);
  if (examen.anulado) throw c.conflicto('El trámite de este paciente fue anulado.');
  const data = { recibido: true, recibidoPor: autor.nombre, recibidoEn: new Date() };
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.mdtInforme.updateMany({ where: { examenId: examen.id, clase: principal, recibido: false }, data });
    if (!count) {
      if (examen.informes.some((i) => i.clase === principal)) throw c.conflicto('Este informe ya fue recibido.');
      if (examen.tipo !== 'CONTROL') throw c.conflicto('Todavía no hay informe para recibir.');
      await tx.mdtInforme.create({ data: { ...data, examenId: examen.id, clase: principal, fechaEstudio: c.aFecha(c.hoyTexto()), informadoPor: autor.nombre, sinInforme: true } });
    }
    await c.auditar(tx, autor, 'informe_recibido', `Recibió el ${CLASES[principal]} de ${nombreDe(examen)}${count ? '' : ', sin informe detallado'}.`);
  }, c.OPCIONES_TX).catch((err) => { throw err.code === 'P2002' ? c.conflicto('Este informe ya fue recibido.') : err; });
}

/** Listado por fechas de los exámenes Pre y Post, para entregar. */
async function listado(area, { desde, hasta }) {
  const { principal } = areaDe(area);
  const filas = await prisma.mdtInforme.findMany({
    where: { clase: principal, sinInforme: false, fechaEstudio: { gte: c.aFecha(desde), lte: c.aFecha(hasta) }, examen: { is: { anulado: false, tipo: { in: ['PRE', 'POST'] } } } },
    include: { examen: true }, orderBy: [{ fechaEstudio: 'asc' }, { id: 'asc' }],
  });
  const rx = principal === 'RX';
  return {
    titulo: rx ? 'LISTADO DE INFORMES RADIOLÓGICOS' : 'LISTADO DE INFORMES DE LABORATORIO',
    secciones: [{
      columnas: ['N°', ...(rx ? [] : ['Código']), 'Paciente', 'Empresa', 'Tipo', ...(rx ? ['Proyección'] : []), 'F. estudio', 'Estado'],
      filas: filas.map((i, n) => [n + 1, ...(rx ? [] : [i.codigo || '—']), nombreDe(i.examen), i.examen.empresa, c.TIPOS[i.examen.tipo],
        ...(rx ? [PROYECCION.find(([k]) => k === i.datos.proyeccion)?.[1] ?? '—'] : []), c.fechaCorta(dia(i.fechaEstudio)), i.recibido ? 'Recibido' : 'Enviado']),
      total: `Total de informes: ${filas.length}`,
    }],
  };
}

module.exports = { AREAS, mapInforme, listar, obtener, guardar, listarRecepcion, recibir, listado };
