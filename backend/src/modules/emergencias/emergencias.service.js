const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { porCi } = require('../../utils/filtro-ci');
const hl7Service = require('../hl7/hl7.service');

function calcularEdad(fechaNac) {
  const hoy = new Date();
  const nac = new Date(fechaNac);
  let edad = hoy.getFullYear() - nac.getFullYear();
  const m = hoy.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
  return edad;
}

const ESTADOS_TRIAJE = ['espera', 'en_atencion', 'observacion', 'derivado', 'alta'];
const ESTADOS_OBSERVACION = ['estable', 'critico', 'mejorando'];

async function listarTriaje(filtro = {}) {
  const registros = await prisma.triaje.findMany({
    where: porCi(filtro),
    orderBy: { id: 'asc' },
  });
  return registros.map(mapTriaje);
}

async function registrarIngreso({ numeroDocumento, nombres, primerApellido, segundoApellido, fechaNacimiento, sexo }) {
  const creado = await prisma.triaje.create({
    data: {
      nombre: `${primerApellido} ${segundoApellido ?? ''}`.trim() + `, ${nombres}`,
      ci: numeroDocumento,
      edad: calcularEdad(fechaNacimiento),
      genero: sexo,
      nivel: 'III',
      color: 'amarillo',
      motivo: 'Por determinar en triaje',
      fechaIngreso: new Date(),
      horaIngreso: new Date().toTimeString().slice(0, 5),
      estado: 'espera',
      urgente: false,
    },
  });
  hl7Service.generarAdtA04Emergencia(mapTriaje(creado)).catch(() => {});
  return mapTriaje(creado);
}

/**
 * Registra un triaje completo capturado directamente por el personal
 * (nivel/color/motivo/urgencia ya evaluados), a diferencia de registrarIngreso
 * que es una admisión rápida desde Afiliación con esos datos por determinar.
 * Antes esta pantalla ("Nuevo paciente" en /emergencias/triaje) solo fingía
 * guardar en memoria.
 */
async function crearTriajeManual({ nombre, ci, edad, genero, motivo, nivel, color, urgente }) {
  const creado = await prisma.triaje.create({
    data: {
      nombre, ci, edad: Number(edad), genero,
      nivel, color,
      motivo,
      fechaIngreso: new Date(),
      horaIngreso: new Date().toTimeString().slice(0, 5),
      estado: 'espera',
      urgente: !!urgente,
    },
  });
  hl7Service.generarAdtA04Emergencia(mapTriaje(creado)).catch(() => {});
  return mapTriaje(creado);
}

/**
 * Transiciona un triaje en espera hacia 'en_atencion': antes ningún flujo hacía
 * esta transición, por lo que la pantalla de Atención nunca mostraba pacientes
 * (registrarAtencion exige estado 'en_atencion' pero nada lo asignaba).
 */
async function iniciarAtencion(triajeId) {
  const triaje = await prisma.triaje.findUnique({ where: { id: Number(triajeId) } });
  if (!triaje) {
    throw new ApiError(404, 'triaje_no_encontrado', 'El registro de triaje no existe');
  }
  if (triaje.estado !== 'espera') {
    throw new ApiError(409, 'estado_invalido', 'Solo un paciente en espera puede pasar a atención');
  }
  const actualizado = await prisma.triaje.update({
    where: { id: triaje.id },
    data: { estado: 'en_atencion' },
  });
  return mapTriaje(actualizado);
}

const ESTADOS_EGRESO_ATENCION = ['alta', 'internacion', 'cirugia', 'uti', 'traslado'];

/**
 * Registra la nota clínica de atención de un paciente en triaje (estado en_atencion)
 * y cierra ese ciclo de triaje: 'alta' cierra como alta directa, cualquier otro
 * destino (internación/cirugía/UTI/traslado) lo deja como 'derivado' para que el
 * flujo correspondiente (Internación, Quirúrgico, UTI) lo recoja.
 * Antes esta pantalla ("Atención" en /emergencias/atencion) solo fingía guardar en memoria.
 */
async function registrarAtencion(triajeId, { motivo, procedimientos, diagnosticoId, estadoEgreso, observaciones }) {
  if (!ESTADOS_EGRESO_ATENCION.includes(estadoEgreso)) {
    throw new ApiError(400, 'estado_invalido', `estadoEgreso debe ser uno de: ${ESTADOS_EGRESO_ATENCION.join(', ')}`);
  }
  const triaje = await prisma.triaje.findUnique({ where: { id: Number(triajeId) } });
  if (!triaje) {
    throw new ApiError(404, 'triaje_no_encontrado', 'El registro de triaje no existe');
  }
  if (triaje.estado !== 'en_atencion') {
    throw new ApiError(409, 'estado_invalido', 'El paciente ya no está en atención activa');
  }

  const actualizado = await prisma.triaje.update({
    where: { id: triaje.id },
    data: {
      motivo: motivo || triaje.motivo,
      procedimientos: procedimientos ?? null,
      diagnosticoId: diagnosticoId ? Number(diagnosticoId) : null,
      observaciones: observaciones ?? null,
      estadoEgreso,
      estado: estadoEgreso === 'alta' ? 'alta' : 'derivado',
    },
  });
  return mapTriaje(actualizado);
}

async function listarObservacion(filtro = {}) {
  const registros = await prisma.pacienteObservacion.findMany({
    where: porCi(filtro),
    orderBy: { id: 'asc' },
  });
  return registros.map(mapObservacion);
}

/** Mueve un paciente de Triaje a Observación, creando el registro real y cerrando el triaje. */
async function moverAObservacion(triajeId, { cama, medico }) {
  const triaje = await prisma.triaje.findUnique({ where: { id: Number(triajeId) } });
  if (!triaje) {
    throw new ApiError(404, 'triaje_no_encontrado', 'El registro de triaje no existe');
  }
  if (triaje.estado !== 'espera' && triaje.estado !== 'en_atencion') {
    throw new ApiError(409, 'estado_invalido', 'El paciente ya no está en espera/atención de triaje');
  }

  const [, observacion] = await prisma.$transaction([
    prisma.triaje.update({ where: { id: triaje.id }, data: { estado: 'observacion' } }),
    prisma.pacienteObservacion.create({
      data: {
        triajeId: triaje.id,
        nombre: triaje.nombre,
        ci: triaje.ci,
        cama: cama ?? '',
        diagnostico: triaje.motivo,
        horaIngreso: new Date().toTimeString().slice(0, 5),
        fechaIngreso: new Date(),
        medico: medico ?? '',
        estado: 'estable',
        horasEnObservacion: 0,
        historial: [],
      },
    }),
  ]);

  return mapObservacion(observacion);
}

async function actualizarEstadoObservacion(id, nuevoEstado, nota) {
  if (!ESTADOS_OBSERVACION.includes(nuevoEstado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_OBSERVACION.join(', ')}`);
  }
  const actual = await prisma.pacienteObservacion.findUnique({ where: { id: Number(id) } });
  if (!actual) {
    throw new ApiError(404, 'paciente_no_encontrado', 'El paciente en observación no existe');
  }
  const evento = { fecha: new Date().toISOString(), estadoAnterior: actual.estado, estadoNuevo: nuevoEstado, nota };
  const actualizado = await prisma.pacienteObservacion.update({
    where: { id: Number(id) },
    data: { estado: nuevoEstado, historial: [evento, ...(actual.historial ?? [])] },
  });
  return mapObservacion(actualizado);
}

async function darDeAlta(id, nota) {
  const actual = await prisma.pacienteObservacion.findUnique({ where: { id: Number(id) } });
  if (!actual) {
    throw new ApiError(404, 'paciente_no_encontrado', 'El paciente en observación no existe');
  }
  const ahora = new Date();
  const evento = { fecha: ahora.toISOString(), estadoAnterior: actual.estado, estadoNuevo: actual.estado, nota: nota || 'Alta médica' };
  const actualizado = await prisma.pacienteObservacion.update({
    where: { id: Number(id) },
    data: { dadoDeAlta: true, fechaAlta: ahora, historial: [evento, ...(actual.historial ?? [])] },
  });
  return mapObservacion(actualizado);
}

async function listarRecursos() {
  const registros = await prisma.recursoEmergencia.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapRecurso);
}

function mapTriaje(t) {
  return {
    id: t.id,
    nombre: t.nombre,
    ci: t.ci,
    edad: t.edad,
    genero: t.genero,
    nivel: t.nivel,
    color: t.color,
    motivo: t.motivo,
    fechaIngreso: t.fechaIngreso ? t.fechaIngreso.toISOString() : null,
    horaIngreso: t.horaIngreso,
    estado: t.estado,
    urgente: t.urgente,
    procedimientos: t.procedimientos ?? undefined,
    diagnosticoId: t.diagnosticoId ?? undefined,
    observaciones: t.observaciones ?? undefined,
    estadoEgreso: t.estadoEgreso ?? undefined,
  };
}

function mapObservacion(p) {
  return {
    id: p.id,
    triajeId: p.triajeId,
    nombre: p.nombre,
    ci: p.ci,
    cama: p.cama,
    diagnostico: p.diagnostico,
    horaIngreso: p.horaIngreso,
    fechaIngreso: p.fechaIngreso ? p.fechaIngreso.toISOString() : null,
    medico: p.medico,
    estado: p.estado,
    horasEnObservacion: p.horasEnObservacion,
    historial: p.historial ?? [],
    dadoDeAlta: p.dadoDeAlta,
    fechaAlta: p.fechaAlta ? p.fechaAlta.toISOString() : undefined,
  };
}

function mapRecurso(r) {
  return {
    id: r.id,
    nombre: r.nombre,
    categoria: r.categoria,
    disponible: r.disponible,
    total: r.total,
    unidad: r.unidad,
  };
}

module.exports = { listarTriaje, registrarIngreso, crearTriajeManual, iniciarAtencion, registrarAtencion, listarObservacion, moverAObservacion, actualizarEstadoObservacion, darDeAlta, listarRecursos };
