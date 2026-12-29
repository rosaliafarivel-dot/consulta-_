/** Registro administrativo: visto bueno o elaboración de documentos que no pasaron por consulta. */
const c = require('./comun');
const { medicosQueAtienden, medicoQueAtiende, mapTurno } = require('./turnos.service');
const { prisma, dia, nombreDe } = c;

const TIPOS_REGISTRO = { VISTO_BUENO: 'Visto Bueno', ELABORACION: 'Elaboración' };
const mapRegistro = (r) => ({
  id: r.id, fecha: dia(r.fecha), medico: r.medico, tipo: r.tipo, tipo_texto: TIPOS_REGISTRO[r.tipo], nro_cit: r.nroCit, referencia: r.referencia, registrado_por: r.registradoPor,
  paciente: r.turno?.examen ? nombreDe(r.turno.examen) : null,
});

async function listar({ medico, desde, hasta } = {}) {
  const rango = c.entre(desde, hasta);
  const [filas, derivados, medicos] = await Promise.all([
    prisma.mdtRegistro.findMany({ where: { ...(medico ? { medicoId: c.leerId(medico) } : {}), ...(rango ? { fecha: rango } : {}) }, include: { turno: { include: { examen: true } } }, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], take: 300 }),
    prisma.mdtTurno.findMany({ where: { derivado: true, anulado: false, registro: { is: null } }, include: { examen: true }, orderBy: [{ fecha: 'desc' }, { ficha: 'asc' }], take: 200 }),
    medicosQueAtienden(),
  ]);
  // Una incapacidad ocupa varias fichas: se registra una sola vez.
  const conRegistro = new Set((await prisma.mdtRegistro.findMany({ where: { turno: { is: { examenId: { in: derivados.map((t) => t.examenId) } } } }, select: { turno: { select: { examenId: true, fecha: true } } } })).map((r) => `${r.turno.examenId}-${dia(r.turno.fecha)}`));
  const pendientes = [];
  for (const t of derivados) {
    const clave = `${t.examenId}-${dia(t.fecha)}`;
    if (conRegistro.has(clave)) continue;
    conRegistro.add(clave);
    pendientes.push(mapTurno(t));
  }
  return { registros: filas.map(mapRegistro), pendientes, medicos: medicos.map((m) => ({ id: m.id, nombre: m.nombre })), tipos: Object.entries(TIPOS_REGISTRO) };
}

async function crear(b, autor) {
  if (!Object.hasOwn(TIPOS_REGISTRO, b?.tipo ?? '')) throw c.invalido('Selecciona el tipo de registro.');
  const [nroCit, referencia] = [c.mayusculas(b.nro_cit, 100), c.mayusculas(b.referencia, 300)];
  if (!nroCit || !referencia) throw c.invalido('Escribe el Nro. CIT y la referencia.');
  const fecha = c.leerFecha(b.fecha, 'Fecha');
  if (fecha > c.hoyTexto()) throw c.invalido('Fecha: no puede ser posterior a hoy.');
  const turno = b.turno_id ? await prisma.mdtTurno.findFirst({ where: { id: c.leerId(b.turno_id), derivado: true, anulado: false } }) : null;
  if (b.turno_id && !turno) throw c.noExiste('La derivación no existe.');
  const medico = turno ? { id: turno.medicoId, nombre: turno.medico } : await medicoQueAtiende(b.medico_id);
  await prisma.$transaction(async (tx) => {
    await tx.mdtRegistro.create({ data: { turnoId: turno?.id ?? null, medicoId: medico.id, medico: medico.nombre, fecha: c.aFecha(fecha), tipo: b.tipo, nroCit, referencia, registradoPor: autor.nombre } });
    await c.auditar(tx, autor, 'registro_creado', `Registró ${TIPOS_REGISTRO[b.tipo]} CIT ${nroCit} de ${medico.nombre}.`);
  }, c.OPCIONES_TX).catch((err) => { throw err.code === 'P2002' ? c.conflicto('Esta derivación ya fue registrada.') : err; });
}

async function eliminar(id, autor) {
  const r = await prisma.mdtRegistro.findFirst({ where: { id: c.leerId(id) } });
  if (!r) throw c.noExiste('El registro no existe.');
  await prisma.$transaction(async (tx) => {
    await tx.mdtRegistro.delete({ where: { id: r.id } });
    await c.auditar(tx, autor, 'registro_eliminado', `Eliminó el registro ${TIPOS_REGISTRO[r.tipo]} CIT ${r.nroCit} de ${r.medico}, del ${c.fechaCorta(dia(r.fecha))}.`);
  }, c.OPCIONES_TX);
}

module.exports = { TIPOS_REGISTRO, listar, crear, eliminar };
