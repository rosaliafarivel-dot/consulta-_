/** Fichas de los médicos: 22 por día, más las extras. Un bloqueo es una ficha sin paciente. */
const c = require('./comun');
const { nombreDe: nombreMedico, TIPOS_MEDICO } = require('./catalogos.service');
const { prisma, dia, nombreDe } = c;

const FICHAS_MEDICO = 22;
const MAXIMA_FICHA = 99;
const PACIENTE = { examen: true };

/** Médicos marcados para atender aquí. Los radiólogos no reciben fichas. */
async function medicosQueAtienden() {
  const propios = await prisma.mdtMedico.findMany({ where: { activo: true, tipo: { not: 'RADIOLOGO' } } });
  const medicos = await prisma.medico.findMany({ where: { id: { in: propios.map((m) => m.medicoId) }, estado: 'activo' }, orderBy: [{ apellidoPaterno: 'asc' }, { nombre: 'asc' }] });
  return medicos.map((m) => {
    const propio = propios.find((p) => p.medicoId === m.id);
    return { id: m.id, nombre: nombreMedico(m), tipo: propio.tipo, tipo_texto: TIPOS_MEDICO[propio.tipo], consultorio: propio.consultorio };
  });
}

async function medicoQueAtiende(id) {
  const medico = (await medicosQueAtienden()).find((m) => m.id === c.leerId(id, 'Selecciona el médico.'));
  if (!medico) throw c.invalido('El médico no está activo en Medicina del Trabajo.');
  return medico;
}

const mapTurno = (t) => ({
  id: t.id, ficha: t.ficha, tipo: t.tipo, fecha: dia(t.fecha), medico_id: t.medicoId, medico: t.medico, motivo: t.motivo,
  completado: t.completado, ausente: t.ausente, derivado: t.derivado, observacion: t.observacion, revisado_en: t.revisadoEn, paciente: t.examen ? c.mapPaciente(t.examen) : null,
});

async function tablero() {
  const hoy = c.aFecha(c.hoyTexto());
  const [medicos, turnos] = await Promise.all([medicosQueAtienden(), prisma.mdtTurno.findMany({ where: { fecha: hoy, anulado: false }, include: PACIENTE, orderBy: { ficha: 'asc' } })]);
  // Si un médico dejó de atender, sus fichas de hoy siguen a la vista.
  for (const t of turnos) if (!medicos.some((m) => m.id === t.medicoId)) medicos.push({ id: t.medicoId, nombre: t.medico, tipo: null, tipo_texto: 'Ya no atiende', consultorio: null });
  return {
    fecha: dia(hoy),
    medicos: medicos.map((m) => {
      const suyos = turnos.filter((t) => t.medicoId === m.id);
      const extras = suyos.filter((t) => t.ficha > FICHAS_MEDICO);
      const base = suyos.filter((t) => t.ficha <= FICHAS_MEDICO);
      const bloqueadas = base.filter((t) => t.tipo === 'BLOQUEO').length;
      return {
        ...m, ofertadas: FICHAS_MEDICO, asignadas: base.length - bloqueadas, bloqueadas, libres: FICHAS_MEDICO - base.length, extras: extras.length,
        siguiente_extra: Math.max(FICHAS_MEDICO, ...extras.map((t) => t.ficha)) + 1, turnos: suyos.map(mapTurno),
      };
    }),
  };
}

/** Pacientes que se pueden pasar hoy a consulta. Con búsqueda aparecen todos los no anulados. */
async function disponibles({ q } = {}) {
  const hoy = c.aFecha(c.hoyTexto());
  const busqueda = c.texto(q, 100);
  const sinFicha = { anulado: false, turnos: { none: { fecha: hoy, anulado: false } } };
  const where = busqueda.length >= 3
    ? { ...sinFicha, AND: [{ OR: [{ AND: c.buscarNombre(busqueda) }, { matricula: c.contiene(busqueda) }, { nroRecibo: c.contiene(busqueda) }] }] }
    : { ...sinFicha, ...c.SIN_REVISAR, AND: [{ turnos: sinFicha.turnos }, { OR: [
      { tipo: { not: 'INCAP' }, fechaProgramada: { lte: hoy }, OR: [{ fechaCaducidad: null }, { fechaCaducidad: { gte: hoy } }] },
      { tipo: 'INCAP', OR: [{ fechaSolicitud: hoy }, { fechaRevision: hoy }] },
    ] }] };
  const filas = await prisma.mdtExamen.findMany({ where, include: { turnos: { where: { completado: true, anulado: false }, select: { id: true } } }, orderBy: [{ apellidoPaterno: 'asc' }, { nombres: 'asc' }], take: 300 });
  return filas.map((e) => ({ ...c.mapPaciente(e), fecha_programada: dia(e.fechaProgramada), fecha_revision: dia(e.fechaRevision), revisado: e.turnos.length > 0 }));
}

const lista = (fichas) => (fichas.length === 1 ? `la ficha ${fichas[0]}` : `las fichas ${fichas[0]} a ${fichas[fichas.length - 1]}`);

/**
 * Pone al paciente en las fichas indicadas. La base impide que dos personas tomen la misma ficha a la vez;
 * quien llama debe hacerlo dentro de `conFichas`.
 */
async function ocupar(tx, { examen, medico, fecha, ficha, cantidad = 1 }, autor) {
  if (medico.tipo === 'GENERAL' && examen.tipo !== 'PRE') throw c.invalido(`${medico.nombre} es médico general y solo puede atender exámenes preocupacionales.`);
  const n = Number(ficha);
  if (!Number.isInteger(n) || n < 1 || n + cantidad - 1 > MAXIMA_FICHA) throw c.invalido('Selecciona una ficha válida.');
  const fichas = Array.from({ length: cantidad }, (_, i) => n + i);
  const ocupada = await tx.mdtTurno.findFirst({ where: { fecha, medicoId: medico.id, ficha: { in: fichas }, anulado: false }, orderBy: { ficha: 'asc' } });
  if (ocupada) throw c.conflicto(`La ficha ${ocupada.ficha} de ${medico.nombre} está ${ocupada.tipo === 'BLOQUEO' ? 'bloqueada' : 'ocupada'}.${cantidad > 1 ? ` Se necesitan libres ${lista(fichas)}.` : ''}`);
  if (await tx.mdtTurno.findFirst({ where: { fecha, examenId: examen.id, anulado: false } })) throw c.conflicto('El paciente ya tiene ficha para ese día.');
  for (const numero of fichas) {
    await tx.mdtTurno.create({ data: { fecha, medicoId: medico.id, medico: medico.nombre, ficha: numero, tipo: examen.tipo, examenId: examen.id, creadoPor: autor.nombre } });
  }
  await tx.mdtExamen.update({ where: { id: examen.id }, data: { fechaRevision: fecha } });
  await c.auditar(tx, autor, 'ficha_asignada', `Asignó ${lista(fichas)} de ${medico.nombre} del ${c.fechaCorta(dia(fecha))} a ${nombreDe(examen)}.`);
}

async function conFichas(operacion) {
  try {
    return await prisma.$transaction(operacion, c.OPCIONES_TX);
  } catch (err) {
    if (err.code === 'P2002') throw c.conflicto('Otra persona acaba de tomar esa ficha. Actualiza la pantalla y elige otra.');
    throw err;
  }
}

function leerCantidad(tipo, valor) {
  if (tipo !== 'INCAP') return 1;
  const n = Number(valor ?? 2);
  if (!Number.isInteger(n) || n < 1 || n > FICHAS_MEDICO) throw c.invalido(`La cantidad de fichas va de 1 a ${FICHAS_MEDICO}.`);
  return n;
}

async function asignar(cuerpo, autor) {
  const examen = await prisma.mdtExamen.findFirst({ where: { id: c.leerId(cuerpo?.examen_id, 'Selecciona el paciente.') } });
  if (!examen) throw c.noExiste('El paciente no existe.');
  if (examen.anulado) throw c.conflicto('El trámite de este paciente fue anulado.');
  const medico = await medicoQueAtiende(cuerpo.medico_id);
  const datos = { examen, medico, fecha: c.aFecha(c.hoyTexto()), ficha: cuerpo.ficha, cantidad: leerCantidad(examen.tipo, cuerpo.cantidad) };
  await conFichas((tx) => ocupar(tx, datos, autor));
}

async function buscarTurno(id, { deHoy = false } = {}) {
  const turno = await prisma.mdtTurno.findFirst({ where: { id: c.leerId(id), anulado: false, examenId: { not: null } }, include: PACIENTE });
  if (!turno || !turno.examen) throw c.noExiste('La ficha no existe o ya fue liberada.');
  if (deHoy && dia(turno.fecha) !== c.hoyTexto()) throw c.conflicto('Solo se puede registrar la atención del día.');
  return turno;
}

/** Las fichas que ocupa el mismo paciente ese día (la incapacidad usa varias seguidas). */
const mismasFichas = (t) => ({ fecha: t.fecha, examenId: t.examenId, medicoId: t.medicoId, anulado: false });

async function liberar(id, cuerpo, autor) {
  const turno = await buscarTurno(id);
  const motivo = c.exigirMotivo(cuerpo?.motivo, 'Indica por qué se libera la ficha.');
  if (turno.completado) throw c.conflicto('El paciente ya fue atendido: su ficha no se puede liberar.');
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.mdtTurno.updateMany({ where: { ...mismasFichas(turno), completado: false }, data: { anulado: true, motivo } });
    if (!count) throw c.conflicto('La ficha ya fue liberada.');
    // Queda disponible para volver a citarlo.
    if (!await tx.mdtTurno.findFirst({ where: { examenId: turno.examenId, anulado: false } })) await tx.mdtExamen.update({ where: { id: turno.examenId }, data: { fechaRevision: null } });
    await c.auditar(tx, autor, 'ficha_liberada', `Liberó la ficha ${turno.ficha} de ${turno.medico} del ${c.fechaCorta(dia(turno.fecha))}, de ${nombreDe(turno.examen)}. Motivo: ${motivo}`);
  }, c.OPCIONES_TX);
}

async function alternarAusente(id, autor) {
  const turno = await buscarTurno(id, { deHoy: true });
  if (turno.completado) throw c.conflicto('El paciente ya fue atendido.');
  await prisma.$transaction(async (tx) => {
    await tx.mdtTurno.updateMany({ where: mismasFichas(turno), data: { ausente: !turno.ausente } });
    await c.auditar(tx, autor, 'asistencia_registrada', `${nombreDe(turno.examen)}, ficha ${turno.ficha}: ${turno.ausente ? 'sí se presentó' : 'no se presentó'}.`);
  }, c.OPCIONES_TX);
}

/** Marca atendidas las fichas del paciente, con la hora de la revisión. */
const completar = (tx, turno, extra = {}) => tx.mdtTurno.updateMany({ where: { ...mismasFichas(turno), completado: false }, data: { completado: true, ausente: false, revisadoEn: new Date(), ...extra } });

// ── Bloqueo de fichas ────────────────────────────────────────────

async function listarBloqueos({ medico, fecha } = {}) {
  const dia_ = c.esFecha(fecha) ? fecha : c.hoyTexto();
  const medicos = await medicosQueAtienden();
  const elegido = medicos.find((m) => m.id === Number(medico)) ?? null;
  const [turnos, bloqueos] = await Promise.all([
    elegido ? prisma.mdtTurno.findMany({ where: { fecha: c.aFecha(dia_), medicoId: elegido.id, anulado: false, ficha: { lte: FICHAS_MEDICO } }, include: PACIENTE }) : [],
    prisma.mdtTurno.findMany({ where: { tipo: 'BLOQUEO', anulado: false, fecha: { gte: c.aFecha(c.hoyTexto()) } }, orderBy: [{ fecha: 'asc' }, { medico: 'asc' }, { ficha: 'asc' }], take: 500 }),
  ]);
  return {
    medicos, fecha: dia_, medico_id: elegido?.id ?? null,
    fichas: elegido ? Array.from({ length: FICHAS_MEDICO }, (_, i) => {
      const t = turnos.find((x) => x.ficha === i + 1);
      return { ficha: i + 1, estado: !t ? 'libre' : t.tipo === 'BLOQUEO' ? 'bloqueada' : 'ocupada', detalle: t ? (t.examen ? nombreDe(t.examen) : t.motivo) : '' };
    }) : [],
    bloqueos: bloqueos.map((b) => ({ id: b.id, fecha: dia(b.fecha), medico: b.medico, ficha: b.ficha, motivo: b.motivo, por: b.creadoPor })),
  };
}

async function bloquear(cuerpo, autor) {
  const medico = await medicoQueAtiende(cuerpo?.medico_id);
  const fecha = c.leerFecha(cuerpo.fecha, 'Fecha');
  if (fecha < c.hoyTexto()) throw c.invalido('No se pueden bloquear fichas de días pasados.');
  const motivo = c.exigirMotivo(cuerpo.motivo, 'El motivo del bloqueo es obligatorio.');
  const pedidas = [...new Set((Array.isArray(cuerpo.fichas) ? cuerpo.fichas : []).map(Number))].filter((n) => Number.isInteger(n) && n >= 1 && n <= FICHAS_MEDICO).sort((x, y) => x - y);
  if (!pedidas.length) throw c.invalido('Selecciona al menos una ficha para bloquear.');
  return conFichas(async (tx) => {
    const ocupadas = (await tx.mdtTurno.findMany({ where: { fecha: c.aFecha(fecha), medicoId: medico.id, ficha: { in: pedidas }, anulado: false }, select: { ficha: true } })).map((t) => t.ficha);
    const libres = pedidas.filter((n) => !ocupadas.includes(n));
    if (!libres.length) throw c.conflicto('Las fichas elegidas ya están ocupadas o bloqueadas.');
    for (const ficha of libres) await tx.mdtTurno.create({ data: { fecha: c.aFecha(fecha), medicoId: medico.id, medico: medico.nombre, ficha, tipo: 'BLOQUEO', motivo, creadoPor: autor.nombre } });
    await c.auditar(tx, autor, 'fichas_bloqueadas', `Bloqueó las fichas ${libres.join(', ')} de ${medico.nombre} del ${c.fechaCorta(fecha)}. Motivo: ${motivo}`);
    return { bloqueadas: libres.length, omitidas: ocupadas.length };
  });
}

async function desbloquear(id, autor) {
  const bloqueo = await prisma.mdtTurno.findFirst({ where: { id: c.leerId(id), tipo: 'BLOQUEO', anulado: false } });
  if (!bloqueo) throw c.noExiste('El bloqueo no existe.');
  await prisma.$transaction(async (tx) => {
    await tx.mdtTurno.update({ where: { id: bloqueo.id }, data: { anulado: true } });
    await c.auditar(tx, autor, 'ficha_desbloqueada', `Desbloqueó la ficha ${bloqueo.ficha} de ${bloqueo.medico} del ${c.fechaCorta(dia(bloqueo.fecha))}.`);
  }, c.OPCIONES_TX);
}

module.exports = {
  FICHAS_MEDICO, medicosQueAtienden, medicoQueAtiende, mapTurno, tablero, disponibles, asignar, ocupar, conFichas, leerCantidad, buscarTurno, mismasFichas, liberar, alternarAusente, completar,
  listarBloqueos, bloquear, desbloquear,
};
