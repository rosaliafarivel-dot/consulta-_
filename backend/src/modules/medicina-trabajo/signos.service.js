const c = require('./comun');
const { ESTADO_CIVIL } = require('./campos');
const { valorar, calcularImc } = require('./valoracion');
const turnos = require('./turnos.service');
const { prisma, dia, nombreDe } = c;

/** clave → [columna, etiqueta, mínimo y máximo admitidos, decimales, rango esperado]. */
const MEDIDAS = {
  peso: ['peso', 'Peso (kg)', 20, 400, 2], talla: ['talla', 'Talla (m)', 0.5, 2.6, 2],
  sistolica: ['sistolica', 'Presión sistólica', 40, 300, 0, [90, 139]], diastolica: ['diastolica', 'Presión diastólica', 20, 200, 0, [60, 89]],
  cardiaca: ['cardiaca', 'Frecuencia cardíaca', 20, 250, 0, [60, 100]], respiratoria: ['respiratoria', 'Frecuencia respiratoria', 5, 80, 0, [12, 20]],
  temperatura: ['temperatura', 'Temperatura', 30, 45, 1, [36, 37.5]], saturacion: ['saturacion', 'Saturación de O₂', 30, 100, 0, [95, 100]],
};

function mapSignos(s) {
  if (!s) return null;
  const medidas = Object.fromEntries([...Object.keys(MEDIDAS), 'imc'].map((k) => [k, Number(s[k])]));
  return {
    ...medidas, fecha: dia(s.fecha), estado_civil: s.estadoCivil, estado_civil_texto: ESTADO_CIVIL.find(([k]) => k === s.estadoCivil)?.[1] ?? '',
    cargo: s.cargo, observaciones: s.observaciones, registrado_por: s.registradoPor, valoracion: valorar(medidas),
  };
}

function leerSignos(cuerpo) {
  const datos = {};
  const faltan = [];
  for (const [clave, [columna, etiqueta, minimo, maximo, decimales]] of Object.entries(MEDIDAS)) {
    const valor = cuerpo?.[clave];
    if (valor === null || valor === undefined || valor === '') { faltan.push(etiqueta); continue; }
    const n = Number(valor);
    if (!Number.isFinite(n) || n < minimo || n > maximo) throw c.invalido(`${etiqueta}: escribe un valor entre ${minimo} y ${maximo}.`);
    datos[columna] = Number(n.toFixed(decimales));
  }
  if (faltan.length) throw c.invalido(`Completa los campos obligatorios: ${faltan.join(', ')}.`);
  if (datos.diastolica >= datos.sistolica) throw c.invalido('La presión diastólica debe ser menor que la sistólica.');
  const civil = cuerpo.estado_civil || '';
  if (civil && !ESTADO_CIVIL.some(([k]) => k === civil)) throw c.invalido('Selecciona un estado civil de la lista.');
  return { ...datos, imc: calcularImc(datos.peso, datos.talla), estadoCivil: civil, cargo: c.mayusculas(cuerpo.cargo, 200), observaciones: c.mayusculas(cuerpo.observaciones, 1000) };
}

/** Avisos para enfermería al guardar. */
function fueraDeRango(datos) {
  const avisos = Object.values(MEDIDAS).filter(([columna, , , , , rango]) => rango && (datos[columna] < rango[0] || datos[columna] > rango[1])).map(([columna, etiqueta]) => `${etiqueta} ${datos[columna]}`);
  if (datos.imc < 18.5 || datos.imc > 29.9) avisos.push(`IMC ${datos.imc}`);
  return avisos;
}

/** Junta las fichas seguidas de un mismo paciente en una sola fila. */
function porPaciente(filas) {
  const grupos = new Map();
  for (const t of filas) {
    const clave = `${t.examenId}-${t.medicoId}`;
    if (!grupos.has(clave)) grupos.set(clave, { ...turnos.mapTurno(t), ultima_ficha: t.ficha, signos: Boolean(t.examen.signos) });
    else grupos.get(clave).ultima_ficha = t.ficha;
  }
  return [...grupos.values()];
}

/** Los pacientes de hoy, con o sin signos tomados. */
async function pacientesDeHoy(filtro = {}) {
  const filas = await prisma.mdtTurno.findMany({
    where: { fecha: c.aFecha(c.hoyTexto()), anulado: false, examenId: { not: null }, ...filtro },
    include: { examen: { include: { signos: true, informes: { select: { clase: true, recibido: true } } } } }, orderBy: [{ medico: 'asc' }, { ficha: 'asc' }],
  });
  const informes = new Map(filas.map((t) => [t.examenId, t.examen.informes]));
  return porPaciente(filas).map((t) => ({ ...t, informes: informes.get(t.paciente.id) }));
}

async function listar() {
  const filas = (await pacientesDeHoy()).map(({ informes, ...t }) => t);
  return {
    espera: filas.filter((t) => !t.signos && !t.derivado && !t.ausente),
    atendidos: filas.filter((t) => t.signos || t.derivado),
    ausentes: filas.filter((t) => t.ausente && !t.signos && !t.derivado),
  };
}

async function obtener(turnoId) {
  const turno = await turnos.buscarTurno(turnoId);
  const signos = await prisma.mdtSignos.findFirst({ where: { examenId: turno.examenId } });
  return { turno: turnos.mapTurno(turno), signos: mapSignos(signos), estados_civiles: ESTADO_CIVIL };
}

async function guardar(turnoId, cuerpo, autor) {
  const turno = await turnos.buscarTurno(turnoId, { deHoy: true });
  if (turno.derivado) throw c.conflicto('El paciente fue derivado a Registro administrativo.');
  const datos = { ...leerSignos(cuerpo), registradoPor: autor.nombre };
  await prisma.$transaction(async (tx) => {
    const previo = await tx.mdtSignos.findFirst({ where: { examenId: turno.examenId } });
    if (previo) await tx.mdtSignos.update({ where: { id: previo.id }, data: datos });
    else await tx.mdtSignos.create({ data: { ...datos, examenId: turno.examenId, fecha: c.aFecha(c.hoyTexto()) } });
    await tx.mdtTurno.updateMany({ where: turnos.mismasFichas(turno), data: { ausente: false } });
    await c.auditar(tx, autor, 'signos_guardados', `${previo ? 'Corrigió' : 'Registró'} los signos vitales de ${nombreDe(turno.examen)}.`);
  }, c.OPCIONES_TX);
  return { fuera_de_rango: fueraDeRango(datos) };
}

/** El paciente no necesita consulta: su trámite pasa a Registro administrativo. */
async function derivar(turnoId, cuerpo, autor) {
  const turno = await turnos.buscarTurno(turnoId, { deHoy: true });
  const observacion = c.exigirMotivo(cuerpo?.observacion, 'Escribe la observación.');
  await prisma.$transaction(async (tx) => {
    const { count } = await turnos.completar(tx, turno, { derivado: true, observacion });
    if (!count) throw c.conflicto('El paciente ya fue atendido.');
    await c.auditar(tx, autor, 'paciente_derivado', `Derivó a ${nombreDe(turno.examen)} a Registro administrativo. Observación: ${observacion}`);
  }, c.OPCIONES_TX);
}

module.exports = { MEDIDAS, mapSignos, leerSignos, fueraDeRango, pacientesDeHoy, listar, obtener, guardar, derivar };
