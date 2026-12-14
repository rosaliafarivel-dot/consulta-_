const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { porCi } = require('../../utils/filtro-ci');
const hl7Service = require('../hl7/hl7.service');

const ESTADOS_SOLICITUD = ['pendiente', 'en_proceso', 'completada', 'cancelada'];
const ESTADOS_MUESTRA = ['pendiente', 'tomada', 'rechazada'];
const ESTADOS_RESULTADO = ['pendiente', 'parcial', 'completo'];

async function listarCatalogo() {
  const registros = await prisma.estudioLab.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapEstudio);
}

async function listarSolicitudes() {
  const registros = await prisma.solicitudLab.findMany({ orderBy: { id: 'desc' } });
  return registros.map(mapSolicitud);
}

/** Crea la solicitud y, para cada estudio pedido, la muestra pendiente de toma correspondiente. */
async function agregarSolicitud({ paciente, ci, estudios, medicoSolicitante, medicoId, urgente, fichajeReservaId, prs_paciente_id }) {
  const ahora = new Date();
  const catalogo = await prisma.estudioLab.findMany({ where: { nombre: { in: estudios } } });

  const creada = await prisma.$transaction(async (tx) => {
    const solicitud = await tx.solicitudLab.create({
      data: {
        paciente, ci, estudios, medicoSolicitante,
        medicoId: medicoId ?? null,
        fichajeReservaId: fichajeReservaId != null ? Number(fichajeReservaId) : null,
        fichajePacienteId: prs_paciente_id != null ? Number(prs_paciente_id) : null,
        fecha: ahora, hora: ahora.toTimeString().slice(0, 5),
        estado: 'pendiente', urgente: !!urgente,
      },
    });
    for (const nombreEstudio of estudios) {
      const estudio = catalogo.find((e) => e.nombre === nombreEstudio);
      await tx.muestra.create({
        data: {
          solicitudId: solicitud.id, paciente, ci,
          tipo: estudio?.muestra ?? 'No especificado',
          estudio: nombreEstudio,
          hora: ahora.toTimeString().slice(0, 5),
          estado: 'pendiente',
        },
      });
    }
    return solicitud;
  });

  hl7Service.generarOrmO01Laboratorio(mapSolicitud(creada)).catch(() => {});
  return mapSolicitud(creada);
}

async function cancelarSolicitud(id) {
  const solicitud = await prisma.solicitudLab.findUnique({ where: { id: Number(id) } });
  if (!solicitud) {
    throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud de laboratorio no existe');
  }
  if (solicitud.estado === 'completada' || solicitud.estado === 'cancelada') {
    throw new ApiError(409, 'estado_invalido', 'La solicitud ya no puede cancelarse');
  }
  const actualizada = await prisma.solicitudLab.update({ where: { id: solicitud.id }, data: { estado: 'cancelada' } });
  return mapSolicitud(actualizada);
}

async function listarMuestras() {
  const registros = await prisma.muestra.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapMuestra);
}

/** Registra la toma de una muestra; si ya no quedan pendientes, la solicitud pasa a 'en_proceso'. */
async function tomarMuestra(id) {
  const muestra = await prisma.muestra.findUnique({ where: { id: Number(id) } });
  if (!muestra) {
    throw new ApiError(404, 'muestra_no_encontrada', 'La muestra no existe');
  }
  if (muestra.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'La muestra ya fue tomada o rechazada');
  }

  const actualizada = await prisma.muestra.update({ where: { id: muestra.id }, data: { estado: 'tomada' } });

  if (muestra.solicitudId) {
    const pendientes = await prisma.muestra.count({ where: { solicitudId: muestra.solicitudId, estado: 'pendiente' } });
    if (pendientes === 0) {
      await prisma.solicitudLab.update({ where: { id: muestra.solicitudId }, data: { estado: 'en_proceso' } });
    }
  }

  return mapMuestra(actualizada);
}

async function rechazarMuestra(id, motivo) {
  const muestra = await prisma.muestra.findUnique({ where: { id: Number(id) } });
  if (!muestra) {
    throw new ApiError(404, 'muestra_no_encontrada', 'La muestra no existe');
  }
  const actualizada = await prisma.muestra.update({ where: { id: muestra.id }, data: { estado: 'rechazada' } });
  return mapMuestra(actualizada);
}

async function listarResultados(filtro = {}) {
  const registros = await prisma.resultadoLab.findMany({
    where: porCi(filtro),
    orderBy: { id: 'asc' },
  });
  return registros.map(mapResultado);
}

/** Registra el resultado de una solicitud ya en proceso (muestra tomada). */
async function registrarResultado(solicitudId, { valores }) {
  const solicitud = await prisma.solicitudLab.findUnique({ where: { id: Number(solicitudId) } });
  if (!solicitud) {
    throw new ApiError(404, 'solicitud_no_encontrada', 'La solicitud de laboratorio no existe');
  }
  if (solicitud.estado !== 'en_proceso') {
    throw new ApiError(409, 'estado_invalido', 'La solicitud debe tener sus muestras tomadas antes de registrar un resultado');
  }

  const creado = await prisma.resultadoLab.create({
    data: {
      solicitudId: solicitud.id,
      paciente: solicitud.paciente,
      ci: solicitud.ci,
      estudio: solicitud.estudios.join(', '),
      fecha: new Date(),
      valores: valores ?? [],
      estado: 'pendiente',
      medicoSolicitante: solicitud.medicoSolicitante,
      medicoId: solicitud.medicoId,
    },
  });
  return mapResultado(creado);
}

/** Valida (firma) un resultado ya registrado y cierra la solicitud de laboratorio. */
async function validarResultado(id) {
  const resultado = await prisma.resultadoLab.findUnique({ where: { id: Number(id) } });
  if (!resultado) {
    throw new ApiError(404, 'resultado_no_encontrado', 'El resultado no existe');
  }
  const [actualizado] = await prisma.$transaction([
    prisma.resultadoLab.update({ where: { id: resultado.id }, data: { estado: 'completo' } }),
    ...(resultado.solicitudId
      ? [prisma.solicitudLab.update({ where: { id: resultado.solicitudId }, data: { estado: 'completada' } })]
      : []),
  ]);
  hl7Service.generarOruR01Resultado(actualizado).catch(() => {});
  return mapResultado(actualizado);
}

function mapEstudio(e) {
  return {
    est_id: e.id,
    est_codigo: e.codigo,
    est_nombre: e.nombre,
    est_categoria: e.categoria,
    est_muestra: e.muestra,
    est_tiempo_horas: e.tiempoHoras,
    est_activo: e.activo,
  };
}

function mapSolicitud(s) {
  return {
    id: s.id,
    paciente: s.paciente,
    ci: s.ci,
    estudios: s.estudios,
    medicoSolicitante: s.medicoSolicitante,
    medicoId: s.medicoId,
    fecha: s.fecha.toISOString().slice(0, 10),
    hora: s.hora,
    estado: s.estado,
    urgente: s.urgente,
  };
}

function mapMuestra(m) {
  return {
    id: m.id,
    solicitudId: m.solicitudId,
    paciente: m.paciente,
    ci: m.ci,
    tipo: m.tipo,
    estudio: m.estudio,
    hora: m.hora,
    estado: m.estado,
  };
}

function mapResultado(r) {
  return {
    id: r.id,
    solicitudId: r.solicitudId,
    paciente: r.paciente,
    ci: r.ci,
    estudio: r.estudio,
    fecha: r.fecha.toISOString().slice(0, 10),
    valores: r.valores ?? [],
    estado: r.estado,
    medicoSolicitante: r.medicoSolicitante,
    medicoId: r.medicoId,
  };
}

module.exports = {
  listarCatalogo, listarSolicitudes, agregarSolicitud, cancelarSolicitud,
  listarMuestras, tomarMuestra, rechazarMuestra,
  listarResultados, registrarResultado, validarResultado,
};
