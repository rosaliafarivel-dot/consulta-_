const c = require('./comun');
const { TOTAL_FICHAS, horaDeFicha, siguienteFicha } = require('./fichas');
const { leerConfiguracion } = require('./administracion.service');
const LARGO_MATRICULA = 20;
const { GRUPO } = require('./campos');
const { prisma, dia, nombreDe, TIPOS } = c;

/** Lo que hace falta para saber en qué paso está cada trámite. */
const INCLUIR = { signos: { select: { id: true } }, certificado: { select: { id: true } }, turnos: { where: { anulado: false }, select: { medico: true, ficha: true, fecha: true, completado: true }, orderBy: { fecha: 'desc' } } };

const mapFila = (e) => ({
  id: e.id, tipo: e.tipo, nombre: nombreDe(e), nro_recibo: e.nroRecibo, nro_sigep: e.nroSigep, empresa: e.empresa,
  matricula: e.matricula, fecha_solicitud: dia(e.fechaSolicitud), fecha_programada: dia(e.fechaProgramada), fecha_revision: dia(e.fechaRevision),
  ficha: e.ficha, hora: e.horaCita, laboratorio: e.laboratorio, rayos_x: e.rayosX, reprogramado: e.reprogramado, anulado: e.anulado,
  revisado: Boolean(e.turnos?.some((t) => t.completado)), con_signos: Boolean(e.signos), con_certificado: Boolean(e.certificado),
});

const mapExamen = (e) => ({
  ...mapFila(e),
  apellido_paterno: e.apellidoPaterno, apellido_materno: e.apellidoMaterno, nombres: e.nombres, sexo: e.sexo,
  fecha_nacimiento: dia(e.fechaNacimiento), edad: c.edadA(dia(e.fechaNacimiento), c.hoyTexto()), posible_embarazo: e.posibleEmbarazo,
  empresa_id: e.empresaId, fecha_ingreso: dia(e.fechaIngreso), telefono: e.telefono, telefono_encargado: e.telefonoEncargado,
  fecha_caducidad: dia(e.fechaCaducidad), observaciones: e.observaciones,
  nro_historia: e.nroHistoria, ...Object.fromEntries(Object.keys(LAB_CONTROL).map((k) => [k, e.datos[k] === true])), lab_otro: e.datos.lab_otro ?? '',
  interconsulta: e.datos.interconsulta === true, especialidad: e.datos.especialidad ?? '', grupo_sanguineo: e.datos.grupo_sanguineo ?? '',
  atencion: e.turnos?.[0] ? { fecha: dia(e.turnos[0].fecha), medico: e.turnos[0].medico, ficha: e.turnos[0].ficha } : null,
  motivo_cambio: e.motivoCambio, modificado_por: e.modificadoPor, modificado_en: e.modificadoEn,
  motivo_anulacion: e.motivoAnulacion, anulado_por: e.anuladoPor, anulado_en: e.anuladoEn, creado_por: e.creadoPor, creado_en: e.creadoEn,
});

const LAB_CONTROL = { lab_hemograma: 'Hemograma completo', lab_glicemia: 'Glicemia', lab_creatinina: 'Creatinina', lab_ego: 'E.G.O.', lab_perfil_lipidico: 'Perfil lipídico' };

/** Datos de la persona, iguales en todos los trámites. */
function leerPersona(b) {
  const d = {
    apellidoPaterno: c.mayusculas(b.apellido_paterno, 100), apellidoMaterno: c.mayusculas(b.apellido_materno, 100), nombres: c.mayusculas(b.nombres, 150),
    sexo: b.sexo, telefono: c.texto(b.telefono, 20), matricula: c.mayusculas(b.matricula).replace(/ /g, ''),
  };
  if (!d.apellidoPaterno || !d.nombres) throw c.invalido('Escribe el apellido paterno y los nombres.');
  if (!['M', 'F'].includes(d.sexo)) throw c.invalido('Selecciona el sexo.');
  if (d.matricula.length > LARGO_MATRICULA) throw c.invalido(`La matrícula tiene como máximo ${LARGO_MATRICULA} caracteres.`);
  const nacimiento = c.leerFecha(b.fecha_nacimiento, 'Fecha de nacimiento');
  if (nacimiento >= c.hoyTexto() || nacimiento < '1900-01-01') throw c.invalido('Fecha de nacimiento: indica una fecha válida.');
  return { ...d, fechaNacimiento: c.aFecha(nacimiento) };
}

/** Lo propio del control periódico: qué análisis se piden y si va a interconsulta. */
function leerControl(b, laboratorio) {
  const datos = { ...Object.fromEntries(Object.keys(LAB_CONTROL).map((k) => [k, laboratorio && b[k] === true])), lab_otro: laboratorio ? c.mayusculas(b.lab_otro, 150) : '', interconsulta: b.interconsulta === true, especialidad: b.interconsulta === true ? c.mayusculas(b.especialidad, 150) : '', grupo_sanguineo: b.grupo_sanguineo || '' };
  if (datos.interconsulta && !datos.especialidad) throw c.invalido('Escribe la especialidad de la interconsulta.');
  if (datos.grupo_sanguineo && !GRUPO.some(([k]) => k === datos.grupo_sanguineo)) throw c.invalido('Selecciona un grupo sanguíneo de la lista.');
  return datos;
}

/** Revisa lo escrito en el formulario. Solo se miran los campos conocidos. */
function leerDatos(cuerpo, fechaSolicitud, tipo = 'PRE') {
  const b = cuerpo ?? {};
  const control = tipo === 'CONTROL';
  const d = { ...leerPersona(b), telefonoEncargado: c.texto(b.telefono_encargado, 20), observaciones: c.mayusculas(b.observaciones, 1000), laboratorio: b.laboratorio === true };
  if (control) {
    if (!d.matricula) throw c.invalido('Escribe la matrícula del asegurado.');
    d.nroHistoria = c.mayusculas(b.nro_historia, 50);
    d.datos = leerControl(b, d.laboratorio);
  } else {
    if (tipo === 'PRE') d.matricula = '';
    d.nroRecibo = c.mayusculas(b.nro_recibo, 50);
    d.nroSigep = c.mayusculas(b.nro_sigep, 50);
    if (!d.nroRecibo && !d.nroSigep) throw c.invalido('Debe ingresar al menos el Nro. de Recibo o el Nro. de Documento SIGEP.');
    d.fechaIngreso = c.aFecha(c.leerFecha(b.fecha_ingreso, 'Fecha de ingreso'));
  }
  d.posibleEmbarazo = d.sexo === 'F' && b.posible_embarazo === true;
  d.rayosX = b.rayos_x === true && !d.posibleEmbarazo; // sin placa de tórax ante un posible embarazo
  for (const [campo, clave, etiqueta] of [
    ['fechaProgramada', 'fecha_programada', 'Fecha programada'], ['fechaRevision', 'fecha_revision', 'Fecha de revisión médica'], ['fechaCaducidad', 'fecha_caducidad', 'Fecha de caducidad'],
  ]) {
    const valor = c.leerFecha(b[clave], etiqueta);
    if (valor < fechaSolicitud) throw c.invalido(`${etiqueta}: no puede ser anterior a la fecha de solicitud (${c.fechaCorta(fechaSolicitud)}).`);
    d[campo] = c.aFecha(valor);
  }
  return d;
}

async function empresaDeAlta(id) {
  const empresa = await prisma.empresa.findUnique({ where: { id: c.leerId(id, 'Selecciona la empresa.') }, select: { id: true, razonSocial: true, estado: true } });
  if (!empresa || empresa.estado !== 'alta') throw c.invalido('La empresa no existe o no está de alta en INTEGRA.');
  return { empresaId: empresa.id, empresa: empresa.razonSocial };
}

const fichasUsadas = async (db, fecha, excluirId) => (await db.mdtExamen.findMany({
  where: { fechaProgramada: fecha, anulado: false, ...(excluirId ? { id: { not: excluirId } } : {}) }, select: { ficha: true },
})).map((e) => e.ficha);

/** Fichas del día para Pre, Post y Control: las evaluaciones de incapacidad ocupan parte del cupo. */
const cupoDe = async (db, fecha) => Math.max(0, TOTAL_FICHAS - await db.mdtTurno.count({ where: { fecha, tipo: 'INCAP', anulado: false } }));

/** Asigna la siguiente ficha libre y guarda. Si otra persona tomó la misma a la vez, la base lo rechaza y se intenta con la siguiente. */
async function guardarConFicha(fecha, excluirId, guardar) {
  for (let intento = 1; ; intento++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const ficha = siguienteFicha(await fichasUsadas(tx, fecha, excluirId), await cupoDe(tx, fecha));
        if (!ficha) throw c.conflicto(`Ya no quedan fichas para el ${c.fechaCorta(dia(fecha))}. Elige otra fecha.`);
        return guardar(tx, { fechaProgramada: fecha, ficha, horaCita: horaDeFicha(ficha) });
      }, c.OPCIONES_TX);
    } catch (err) {
      if (err.code !== 'P2002' || intento >= 5) throw err;
    }
  }
}

async function buscarPropio(tipo, id) {
  const examen = await prisma.mdtExamen.findFirst({ where: { id: c.leerId(id), tipo }, include: INCLUIR });
  if (!examen) throw c.noExiste('El registro no existe.');
  return examen;
}

async function buscarVigente(tipo, id) {
  const examen = await buscarPropio(tipo, id);
  if (examen.anulado) throw c.conflicto('Este registro fue anulado y no se puede modificar.');
  if (examen.certificado || examen.turnos.some((t) => t.completado)) throw c.conflicto('El paciente ya fue atendido y este registro no se puede modificar.');
  return examen;
}

async function disponibilidad(fecha) {
  const cuando = c.aFecha(c.leerFecha(fecha, 'Fecha programada'));
  const [usadas, total] = await Promise.all([fichasUsadas(prisma, cuando), cupoDe(prisma, cuando)]);
  return { total, usadas: usadas.length, libres: Math.max(0, total - usadas.length) };
}

async function listar(tipo, f = {}) {
  const condiciones = c.buscarNombre(f.q);
  for (const [clave, campo] of [['recibo', 'nroRecibo'], ['sigep', 'nroSigep'], ['matricula', 'matricula']]) if (c.texto(f[clave])) condiciones.push({ [campo]: c.contiene(c.texto(f[clave], 50)) });
  if (f.empresa) condiciones.push({ empresaId: c.leerId(f.empresa) });
  const campo = { solicitud: 'fechaSolicitud', programada: 'fechaProgramada', revision: 'fechaRevision' }[f.tipo_fecha] ?? 'fechaSolicitud';
  const rango = c.entre(f.desde, f.hasta);
  if (rango) condiciones.push({ [campo]: rango });
  if (f.estado === 'vigentes') condiciones.push({ anulado: false });
  if (f.estado === 'anulados') condiciones.push({ anulado: true });
  if (f.estado === 'atendidos') condiciones.push(c.REVISADO);
  if (f.estado === 'reprogramados') condiciones.push({ reprogramado: true });
  const r = await c.paginar(prisma.mdtExamen, { where: { tipo, AND: condiciones }, include: INCLUIR, orderBy: [{ fechaSolicitud: 'desc' }, { id: 'desc' }] }, f.pagina);
  return { ...r, filas: r.filas.map(mapFila) };
}

/** Si quien programó está en el personal de salud, la boleta lleva su matrícula profesional. */
async function matriculaDe(usuarioId) {
  const consulta = { where: { usuarioId }, select: { registroProfesional: true } };
  return (await prisma.enfermera.findFirst(consulta))?.registroProfesional ?? (await prisma.medico.findFirst(consulta))?.registroProfesional ?? '';
}

async function obtener(tipo, id) {
  const examen = await buscarPropio(tipo, id);
  const [configuracion, matricula] = await Promise.all([leerConfiguracion(), matriculaDe(examen.creadoPorId)]);
  return { ...mapExamen(examen), configuracion, matricula_programador: matricula };
}

async function crear(tipo, cuerpo, autor) {
  const hoy = c.hoyTexto();
  const datos = { ...leerDatos(cuerpo, hoy, tipo), ...(await empresaDeAlta(cuerpo?.empresa_id)), tipo, fechaSolicitud: c.aFecha(hoy), creadoPorId: autor.id, creadoPor: autor.nombre };
  const creado = await guardarConFicha(datos.fechaProgramada, null, async (tx, cita) => {
    const fila = await tx.mdtExamen.create({ data: { ...datos, ...cita } });
    await c.auditar(tx, autor, 'examen_registrado', `Registró el examen ${TIPOS[tipo]} N° ${fila.id} de ${nombreDe(fila)}, ficha ${fila.ficha} del ${c.fechaCorta(dia(fila.fechaProgramada))}.`);
    return fila;
  });
  return obtener(tipo, creado.id);
}

async function actualizar(tipo, id, autor, { data, cambiaFecha, liberar }, accion, detalle) {
  const completar = async (tx, cita = {}) => {
    const { count } = await tx.mdtExamen.updateMany({ where: { id, tipo, anulado: false, ...c.SIN_REVISAR }, data: { ...data, ...cita, modificadoPor: autor.nombre, modificadoEn: new Date() } });
    if (!count) throw c.conflicto('El registro cambió mientras tanto. Vuelve a abrirlo.');
    // Al cambiar la cita, la ficha que tenía con el médico queda libre.
    if (liberar) await tx.mdtTurno.updateMany({ where: { examenId: id, anulado: false }, data: { anulado: true, motivo: liberar } });
    await c.auditar(tx, autor, accion, detalle);
  };
  if (cambiaFecha) await guardarConFicha(data.fechaProgramada, id, completar);
  else await prisma.$transaction((tx) => completar(tx), c.OPCIONES_TX);
  return obtener(tipo, id);
}

async function editar(tipo, id, cuerpo, autor) {
  const examen = await buscarVigente(tipo, id);
  const motivo = c.exigirMotivo(cuerpo?.motivo, 'Indica el motivo de la modificación.');
  const data = { ...leerDatos(cuerpo, dia(examen.fechaSolicitud), tipo), motivoCambio: motivo };
  // Sin cambio de empresa se conserva el nombre guardado, aunque ahora esté de baja.
  if (Number(cuerpo.empresa_id) !== examen.empresaId) Object.assign(data, await empresaDeAlta(cuerpo.empresa_id));
  const cambiaFecha = dia(data.fechaProgramada) !== dia(examen.fechaProgramada);
  return actualizar(tipo, examen.id, autor, { data, cambiaFecha }, 'examen_modificado', `Modificó el examen ${TIPOS[tipo]} N° ${examen.id} de ${nombreDe(examen)}. Motivo: ${motivo}`);
}

async function reprogramar(tipo, id, cuerpo, autor) {
  const examen = await buscarVigente(tipo, id);
  const motivo = c.exigirMotivo(cuerpo?.motivo, 'Indica el motivo de la reprogramación.');
  const hoy = c.hoyTexto();
  const leer = (clave, etiqueta, obligatoria) => {
    if (!cuerpo[clave] && !obligatoria) return null;
    const valor = c.leerFecha(cuerpo[clave], etiqueta);
    if (valor < hoy) throw c.invalido(`${etiqueta}: no puede ser anterior a hoy.`);
    return c.aFecha(valor);
  };
  const data = {
    fechaProgramada: leer('fecha_programada', 'Fecha programada', true), fechaRevision: leer('fecha_revision', 'Fecha de revisión médica'),
    fechaCaducidad: leer('fecha_caducidad', 'Fecha de caducidad'), motivoCambio: motivo, reprogramado: true,
  };
  return actualizar(tipo, examen.id, autor, { data, cambiaFecha: true, liberar: `REPROGRAMACIÓN: ${motivo}` }, 'examen_reprogramado',
    `Reprogramó el examen ${TIPOS[tipo]} N° ${examen.id} de ${nombreDe(examen)} del ${c.fechaCorta(dia(examen.fechaProgramada))} al ${c.fechaCorta(dia(data.fechaProgramada))}. Motivo: ${motivo}`);
}

async function anular(tipo, id, cuerpo, autor) {
  const examen = await buscarVigente(tipo, id);
  if (examen.signos) throw c.conflicto('El paciente ya tiene signos vitales registrados: el trámite no se puede anular.');
  const motivo = c.exigirMotivo(cuerpo?.motivo, 'Indica el motivo de la anulación.');
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.mdtExamen.updateMany({ where: { id: examen.id, anulado: false, signos: { is: null }, ...c.SIN_REVISAR }, data: { anulado: true, motivoAnulacion: motivo, anuladoPor: autor.nombre, anuladoEn: new Date() } });
    if (!count) throw c.conflicto('El registro cambió mientras tanto. Vuelve a abrirlo.');
    await tx.mdtTurno.updateMany({ where: { examenId: examen.id, anulado: false }, data: { anulado: true, motivo: `TRÁMITE ANULADO: ${motivo}` } });
    await c.auditar(tx, autor, 'examen_anulado', `Anuló el examen ${TIPOS[tipo]} N° ${examen.id} de ${nombreDe(examen)}. Motivo: ${motivo}`);
  }, c.OPCIONES_TX);
  return obtener(tipo, examen.id);
}

/** Avisos al llenar el formulario: SIGEP usado en los últimos 12 meses y trámites ya registrados de la misma persona. */
async function coincidencias(tipo, f = {}) {
  const excluir = f.excluir ? { id: { not: c.leerId(f.excluir) } } : {};
  const igual = (valor) => ({ equals: valor, mode: 'insensitive' });
  const sigep = c.texto(f.sigep, 50);
  const [ap, am, nombres] = [c.texto(f.ap, 100), c.texto(f.am, 100), c.texto(f.nombres, 150)];
  const limite = new Date(c.aFecha(c.hoyTexto()).getTime() - 365 * 86400000);
  const [duplicado, tramites] = await Promise.all([
    sigep.length < 3 ? null : prisma.mdtExamen.findFirst({ where: { ...excluir, tipo, anulado: false, nroSigep: igual(sigep), fechaSolicitud: { gte: limite } }, orderBy: { id: 'desc' } }),
    ap.length < 2 || nombres.length < 2 ? [] : prisma.mdtExamen.findMany({ where: { ...excluir, anulado: false, apellidoPaterno: igual(ap), apellidoMaterno: igual(am), nombres: igual(nombres) }, orderBy: { id: 'desc' }, take: 8 }),
  ]);
  return { sigep: duplicado && mapFila(duplicado), tramites: tramites.map((e) => ({ ...mapFila(e), tipo_texto: c.tipoTexto(e) })) };
}

/** Datos de la última vez que vino un asegurado, para no volver a escribirlos. */
async function porMatricula(valor) {
  const matricula = c.mayusculas(valor, 50).replace(/ /g, '');
  const e = matricula.length < 3 ? null : await prisma.mdtExamen.findFirst({ where: { matricula, anulado: false }, orderBy: { id: 'desc' } });
  return { persona: e && { apellido_paterno: e.apellidoPaterno, apellido_materno: e.apellidoMaterno, nombres: e.nombres, sexo: e.sexo, fecha_nacimiento: dia(e.fechaNacimiento), empresa_id: e.empresaId, telefono: e.telefono, nro_historia: e.nroHistoria } };
}

async function inicio() {
  const hoy = c.aFecha(c.hoyTexto());
  const [citas, proximas, mes, libres, atendidos] = await Promise.all([
    prisma.mdtExamen.findMany({ where: { fechaProgramada: hoy, anulado: false }, orderBy: { ficha: 'asc' } }),
    prisma.mdtExamen.count({ where: { fechaProgramada: { gt: hoy }, anulado: false } }),
    prisma.mdtExamen.count({ where: { fechaSolicitud: { gte: c.aFecha(`${c.hoyTexto().slice(0, 7)}-01`) }, anulado: false } }),
    disponibilidad(c.hoyTexto()),
    prisma.mdtTurno.findMany({ where: { fecha: hoy, anulado: false, examenId: { not: null } }, distinct: ['examenId'], select: { completado: true } }),
  ]);
  return {
    resumen: { hoy: citas.length, libres_hoy: libres.libres, proximas, registrados_mes: mes, en_consulta: atendidos.filter((t) => !t.completado).length, atendidos: atendidos.filter((t) => t.completado).length },
    citas: citas.map((e) => ({ ...mapFila(e), tipo_texto: TIPOS[e.tipo] })),
  };
}

module.exports = { LAB_CONTROL, listar, obtener, crear, editar, reprogramar, anular, disponibilidad, coincidencias, porMatricula, inicio, leerPersona, leerDatos, empresaDeAlta };
