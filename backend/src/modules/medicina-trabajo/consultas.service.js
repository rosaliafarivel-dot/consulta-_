/** Historial de atendidos y seguimiento de los trámites de una persona. */
const c = require('./comun');
const { CONCLUSION } = require('./campos');
const { prisma, dia } = c;

const INCLUIR = { signos: { select: { id: true } }, certificado: { select: { medico: true, conclusion: true, finalizado: true, fechaExamen: true } }, informes: { select: { clase: true, recibido: true } }, turnos: { where: { anulado: false }, orderBy: [{ fecha: 'desc' }, { ficha: 'asc' }] } };

/** En qué paso está el trámite: [estado, tono, explicación]. */
function estadoDe(e, verConclusion = true) {
  const hoy = c.hoyTexto();
  const cert = e.certificado;
  const turno = e.turnos[0];
  const [programada, revision] = [dia(e.fechaProgramada), dia(e.fechaRevision)];
  if (e.anulado) return ['ANULADO', 'peligro', e.motivoAnulacion];
  if (e.tipo === 'INCAP' && cert) return cert.finalizado ? ['CONCLUIDO', 'exito', 'Revisión médica finalizada'] : ['EN REVISIÓN', 'aviso', 'Revisión médica en curso, sin finalizar'];
  if (cert) return ['COMPLETADO', 'exito', verConclusion ? `Certificado emitido: ${CONCLUSION[cert.conclusion]}` : 'Certificado emitido'];
  if (turno?.derivado) return ['DERIVADO', 'aviso', 'Pasó a Registro administrativo'];
  if (turno?.completado) return e.tipo === 'CONTROL' ? ['REVISIÓN REALIZADA', 'exito', `Atendido el ${c.fechaCorta(dia(turno.fecha))}`] : ['PENDIENTE CERTIFICADO', 'aviso', `Atendido el ${c.fechaCorta(dia(turno.fecha))}, falta el certificado`];
  if (e.signos) return ['EN EVALUACIÓN', 'aviso', 'Signos vitales registrados, falta la revisión médica'];
  if (programada && programada >= hoy) return ['PROGRAMADO', 'info', `Laboratorio y rayos X para el ${c.fechaCorta(programada)}`];
  if (revision && revision >= hoy) return ['PENDIENTE REVISIÓN', 'aviso', `Revisión médica para el ${c.fechaCorta(revision)}`];
  if (revision || programada) return ['CITA VENCIDA', 'peligro', `La cita del ${c.fechaCorta(revision ?? programada)} no fue atendida`];
  return e.tipo === 'INCAP' ? ['RECIBIDO', 'info', 'Recibido, falta programar la evaluación'] : ['REGISTRADO', 'info', 'Falta programar la cita'];
}

async function historial(f = {}) {
  const q = c.texto(f.q, 100);
  const rango = c.entre(f.desde, f.hasta);
  const where = {
    anulado: false,
    AND: [
      { OR: [{ certificado: { isNot: null } }, { tipo: 'CONTROL', ...c.REVISADO }] }, ...(q ? [{ OR: [{ AND: c.buscarNombre(q) }, { matricula: c.contiene(q) }, { nroRecibo: c.contiene(q) }] }] : []),
      ...(rango ? [{ fechaRevision: rango }] : []), ...(Object.hasOwn(c.TIPOS, f.tipo ?? '') ? [{ tipo: f.tipo }] : []), ...(f.empresa ? [{ empresaId: c.leerId(f.empresa) }] : []),
    ],
  };
  const r = await c.paginar(prisma.mdtExamen, { where, include: INCLUIR, orderBy: [{ fechaRevision: 'desc' }, { id: 'desc' }] }, f.pagina);
  return { ...r, filas: r.filas.map((e) => ({ ...c.mapPaciente(e), fecha: dia(e.certificado?.fechaExamen ?? e.fechaRevision), medico: e.certificado?.medico ?? e.turnos[0]?.medico ?? '—', con_documento: Boolean(e.certificado), estado: estadoDe(e) })) };
}

async function buscarPersonas(q) {
  const busqueda = c.texto(q, 100);
  if (busqueda.length < 2) return [];
  const filas = await prisma.mdtExamen.findMany({ where: { OR: [{ AND: c.buscarNombre(busqueda) }, { matricula: c.contiene(busqueda) }, { nroRecibo: c.contiene(busqueda) }] }, orderBy: { fechaSolicitud: 'desc' }, take: 1000 });
  const personas = new Map();
  for (const e of filas) {
    const clave = [e.apellidoPaterno, e.apellidoMaterno, e.nombres].join('|');
    if (!personas.has(clave)) personas.set(clave, { apellido_paterno: e.apellidoPaterno, apellido_materno: e.apellidoMaterno, nombres: e.nombres, nombre: c.nombreDe(e), empresa: e.empresa, ultima: dia(e.fechaSolicitud), tramites: 0 });
    personas.get(clave).tramites += 1;
  }
  return [...personas.values()].sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')).slice(0, 100);
}

async function tramitesDe({ ap, am, nombres } = {}, acceso = {}) {
  if (!c.texto(ap) || !c.texto(nombres)) throw c.invalido('Selecciona a la persona.');
  const filas = await prisma.mdtExamen.findMany({ where: { apellidoPaterno: c.mayusculas(ap, 100), apellidoMaterno: c.mayusculas(am, 100), nombres: c.mayusculas(nombres, 150) }, include: INCLUIR, orderBy: [{ fechaSolicitud: 'desc' }, { id: 'desc' }] });
  const informe = (e, pedido, clase) => { if (!pedido) return 'No pedido'; const i = e.informes.find((x) => x.clase === clase); return !i ? 'Pendiente' : i.recibido ? 'Recibido' : 'Por recibir'; };
  return filas.map((e) => ({
    ...c.mapPaciente(e), fecha_solicitud: dia(e.fechaSolicitud), fecha_programada: dia(e.fechaProgramada), fecha_revision: dia(e.fechaRevision), medico: e.certificado?.medico ?? e.turnos[0]?.medico ?? (e.derivado || '—'),
    estado: estadoDe(e, acceso.clinico), con_signos: Boolean(e.signos), estado_laboratorio: informe(e, e.laboratorio, 'LAB'), estado_rayos_x: informe(e, e.rayosX, 'RX'), con_documento: Boolean(e.certificado),
  }));
}

module.exports = { estadoDe, historial, buscarPersonas, tramitesDe };
