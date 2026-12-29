const c = require('./comun');
const { leerPersona, empresaDeAlta } = require('./examenes.service');
const { listarEnfermeria } = require('./catalogos.service');
const turnos = require('./turnos.service');
const { prisma, dia, nombreDe } = c;

const ENTREGADO_A = { GESTORA: 'Gestora Pública de Seguridad', JEFATURA: 'Jefatura de Servicios de Salud', INTERESADO: 'Interesado(a)', EMPRESA: 'Empresa' };
const INCLUIR = { signos: { select: { id: true } }, certificado: { select: { id: true, finalizado: true } }, turnos: { where: { anulado: false }, orderBy: [{ fecha: 'desc' }, { ficha: 'asc' }] } };

const mapFila = (e) => {
  const cita = e.turnos[0];
  const fichas = e.turnos.filter((t) => dia(t.fecha) === dia(cita.fecha)).map((t) => t.ficha);
  return {
    ...c.mapPaciente(e), tipo_solicitud: e.tipoSolicitud, fecha_recepcion: dia(e.fechaSolicitud), derivado: e.derivado, anulado: e.anulado, reprogramado: e.reprogramado,
    revisado: e.turnos.some((t) => t.completado), con_signos: Boolean(e.signos), con_revision: Boolean(e.certificado), finalizado: Boolean(e.certificado?.finalizado), fecha_entrega: dia(e.fechaEntrega),
    cita: cita ? { fecha: dia(cita.fecha), medico: cita.medico, desde: fichas[0], hasta: fichas[fichas.length - 1] } : null,
  };
};

const mapDetalle = (e) => ({
  ...mapFila(e), apellido_paterno: e.apellidoPaterno, apellido_materno: e.apellidoMaterno, nombres: e.nombres, empresa_id: e.empresaId, derivado_id: e.derivadoId, observaciones: e.observaciones,
  enfermera_id: e.datos.enfermera_id ?? null, enfermera: e.datos.enfermera ?? '', quien_deriva: e.datos.quien_deriva ?? '', cite_nota: e.datos.cite_nota ?? '', referencia: e.datos.referencia ?? '',
  cite_salida: e.datos.cite_salida ?? '', entregado_a: e.entregadoA ? e.entregadoA.split(',') : [], motivo_cambio: e.motivoCambio, modificado_por: e.modificadoPor, modificado_en: e.modificadoEn,
  motivo_anulacion: e.motivoAnulacion, anulado_por: e.anuladoPor, anulado_en: e.anuladoEn, creado_por: e.creadoPor, destinos: Object.entries(ENTREGADO_A),
});

async function listar(f = {}) {
  const q = c.texto(f.q, 100);
  const rango = c.entre(f.desde, f.hasta);
  const conCita = { turnos: { some: { anulado: false } } };
  const where = {
    tipo: 'INCAP',
    AND: [
      ...(q ? [{ OR: [{ AND: c.buscarNombre(q) }, { matricula: c.contiene(q) }] }] : []), ...(rango ? [{ fechaSolicitud: rango }] : []),
      ...(Object.hasOwn(c.SOLICITUDES, f.solicitud ?? '') ? [{ tipoSolicitud: f.solicitud }] : []),
      ...({
        sin_cita: [{ anulado: false, turnos: { none: { anulado: false } } }], con_cita: [{ anulado: false }, conCita, c.SIN_REVISAR], revisados: [{ anulado: false }, c.REVISADO], anulados: [{ anulado: true }],
      }[f.estado] ?? []),
    ],
  };
  const r = await c.paginar(prisma.mdtExamen, { where, include: INCLUIR, orderBy: [{ fechaSolicitud: 'desc' }, { id: 'desc' }] }, f.pagina);
  return { ...r, filas: r.filas.map(mapFila) };
}

const opciones = async () => ({
  medicos: (await turnos.medicosQueAtienden()).filter((m) => m.tipo === 'TRABAJO'), enfermeras: (await listarEnfermeria()).map((e) => ({ id: e.id, nombre: e.nombre })), solicitudes: Object.entries(c.SOLICITUDES),
});

async function buscar(id, { modificable = false } = {}) {
  const e = await prisma.mdtExamen.findFirst({ where: { id: c.leerId(id), tipo: 'INCAP' }, include: INCLUIR });
  if (!e) throw c.noExiste('La evaluación no existe.');
  if (modificable && e.anulado) throw c.conflicto('Esta evaluación fue anulada y no se puede modificar.');
  return e;
}

const sinRevisar = (e, verbo) => { if (e.turnos.some((t) => t.completado) || e.certificado) throw c.conflicto(`Esta evaluación ya fue revisada médicamente y no se puede ${verbo}.`); };
const obtener = async (id) => mapDetalle(await buscar(id));

async function leerDatos(b, previo) {
  if (!Object.hasOwn(c.SOLICITUDES, b?.tipo_solicitud ?? '')) throw c.invalido('Selecciona el tipo de solicitud.');
  const persona = leerPersona(b);
  if (!persona.matricula) throw c.invalido('Escribe la matrícula del asegurado.');
  const recepcion = c.leerFecha(b.fecha_recepcion, 'Fecha de recepción');
  if (recepcion > c.hoyTexto()) throw c.invalido('Fecha de recepción: no puede ser posterior a hoy.');
  const { medicos, enfermeras } = await opciones();
  const medico = medicos.find((m) => m.id === Number(b.derivado_id)) ?? (previo && previo.derivadoId === Number(b.derivado_id) ? { id: previo.derivadoId, nombre: previo.derivado } : null);
  if (!medico) throw c.invalido('Selecciona el médico del trabajo al que se deriva.');
  const enfermera = b.enfermera_id ? enfermeras.find((e) => e.id === Number(b.enfermera_id)) ?? (previo?.datos.enfermera_id === Number(b.enfermera_id) ? { id: previo.datos.enfermera_id, nombre: previo.datos.enfermera } : null) : null;
  if (b.enfermera_id && !enfermera) throw c.invalido('Selecciona personal de enfermería de la lista.');
  return {
    ...persona, tipoSolicitud: b.tipo_solicitud, fechaSolicitud: c.aFecha(recepcion), derivadoId: medico.id, derivado: medico.nombre, laboratorio: b.laboratorio === true, rayosX: b.rayos_x === true,
    observaciones: c.mayusculas(b.observaciones, 1000),
    datos: { ...(previo?.datos ?? {}), enfermera_id: enfermera?.id ?? null, enfermera: enfermera?.nombre ?? '', quien_deriva: c.mayusculas(b.quien_deriva, 200), cite_nota: c.mayusculas(b.cite_nota, 100), referencia: c.mayusculas(b.referencia, 1000) },
  };
}

async function crear(cuerpo, autor) {
  const datos = { ...(await leerDatos(cuerpo)), ...(await empresaDeAlta(cuerpo.empresa_id)), tipo: 'INCAP', creadoPorId: autor.id, creadoPor: autor.nombre };
  const { id } = await prisma.$transaction(async (tx) => {
    const fila = await tx.mdtExamen.create({ data: datos });
    await c.auditar(tx, autor, 'incapacidad_registrada', `Registró la evaluación de incapacidad N° ${fila.id} de ${nombreDe(fila)}.`);
    return fila;
  }, c.OPCIONES_TX);
  return obtener(id);
}

/** Modifica solo si nadie la anuló ni la revisó mientras tanto. */
async function aplicar(tx, id, data, autor) {
  const { count } = await tx.mdtExamen.updateMany({ where: { id, anulado: false, ...c.SIN_REVISAR }, data: { ...data, modificadoPor: autor.nombre, modificadoEn: new Date() } });
  if (!count) throw c.conflicto('La evaluación cambió mientras tanto. Vuelve a abrirla.');
}

async function editar(id, cuerpo, autor) {
  const e = await buscar(id, { modificable: true });
  sinRevisar(e, 'modificar');
  const motivo = c.exigirMotivo(cuerpo?.motivo, 'Indica el motivo de la modificación.');
  const data = { ...(await leerDatos(cuerpo, e)), motivoCambio: motivo };
  if (Number(cuerpo.empresa_id) !== e.empresaId) Object.assign(data, await empresaDeAlta(cuerpo.empresa_id));
  if (e.turnos.length && data.derivadoId !== e.derivadoId) throw c.conflicto('Ya tiene ficha con el médico actual. Libera la ficha antes de derivarlo a otro.');
  await prisma.$transaction(async (tx) => {
    await aplicar(tx, e.id, data, autor);
    await c.auditar(tx, autor, 'incapacidad_modificada', `Modificó la evaluación de incapacidad N° ${e.id} de ${nombreDe(e)}. Motivo: ${motivo}`);
  }, c.OPCIONES_TX);
  return obtener(id);
}

/** Cita con el médico derivado, en fichas seguidas. Si ya tenía una, se cambia y pide motivo. */
async function programar(id, cuerpo, autor) {
  const e = await buscar(id, { modificable: true });
  sinRevisar(e, 'programar');
  const fecha = c.leerFecha(cuerpo?.fecha, 'Fecha de revisión');
  if (fecha < dia(e.fechaSolicitud)) throw c.invalido(`La fecha de revisión no puede ser anterior a la fecha de recepción (${c.fechaCorta(dia(e.fechaSolicitud))}).`);
  if (fecha < c.hoyTexto()) throw c.invalido('La fecha de revisión no puede ser anterior a hoy.');
  const motivo = e.turnos.length ? c.exigirMotivo(cuerpo.motivo, 'Indica el motivo de la reprogramación.') : '';
  const medico = await turnos.medicoQueAtiende(e.derivadoId);
  const cantidad = turnos.leerCantidad('INCAP', cuerpo.cantidad);
  await turnos.conFichas(async (tx) => {
    if (motivo) {
      await tx.mdtTurno.updateMany({ where: { examenId: e.id, anulado: false, completado: false }, data: { anulado: true, motivo: `REPROGRAMACIÓN: ${motivo}` } });
      await aplicar(tx, e.id, { reprogramado: true, motivoCambio: motivo }, autor);
    }
    await turnos.ocupar(tx, { examen: e, medico, fecha: c.aFecha(fecha), ficha: cuerpo.ficha, cantidad }, autor);
  });
  return obtener(id);
}

async function registrarSalida(id, cuerpo, autor) {
  const e = await buscar(id, { modificable: true });
  const entregados = (Array.isArray(cuerpo?.entregado_a) ? cuerpo.entregado_a : []).filter((k) => Object.hasOwn(ENTREGADO_A, k));
  if (!entregados.length) throw c.invalido('Indica a quién se entregó.');
  const fecha = c.leerFecha(cuerpo.fecha_entrega, 'Fecha de entrega');
  if (fecha < dia(e.fechaSolicitud)) throw c.invalido(`La fecha de entrega no puede ser anterior a la fecha de recepción (${c.fechaCorta(dia(e.fechaSolicitud))}).`);
  if (fecha > c.hoyTexto()) throw c.invalido('La fecha de entrega no puede ser posterior a hoy.');
  await prisma.$transaction(async (tx) => {
    await tx.mdtExamen.update({ where: { id: e.id }, data: { fechaEntrega: c.aFecha(fecha), entregadoA: [...new Set(entregados)].join(','), datos: { ...e.datos, cite_salida: c.mayusculas(cuerpo.cite_salida, 100) } } });
    await c.auditar(tx, autor, 'incapacidad_entregada', `Registró la entrega de la evaluación N° ${e.id} de ${nombreDe(e)} a ${entregados.map((k) => ENTREGADO_A[k]).join(', ')}.`);
  }, c.OPCIONES_TX);
  return obtener(id);
}

async function anular(id, cuerpo, autor) {
  const e = await buscar(id, { modificable: true });
  sinRevisar(e, 'anular');
  const motivo = c.exigirMotivo(cuerpo?.motivo, 'Indica el motivo de la anulación.');
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.mdtExamen.updateMany({ where: { id: e.id, anulado: false, ...c.SIN_REVISAR }, data: { anulado: true, motivoAnulacion: motivo, anuladoPor: autor.nombre, anuladoEn: new Date() } });
    if (!count) throw c.conflicto('La evaluación cambió mientras tanto. Vuelve a abrirla.');
    await tx.mdtTurno.updateMany({ where: { examenId: e.id, anulado: false }, data: { anulado: true, motivo: `TRÁMITE ANULADO: ${motivo}` } });
    await c.auditar(tx, autor, 'incapacidad_anulada', `Anuló la evaluación de incapacidad N° ${e.id} de ${nombreDe(e)}. Motivo: ${motivo}`);
  }, c.OPCIONES_TX);
  return obtener(id);
}

module.exports = { listar, opciones, obtener, crear, editar, programar, registrarSalida, anular };
