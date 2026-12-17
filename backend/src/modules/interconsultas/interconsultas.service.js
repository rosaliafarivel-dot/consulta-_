const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const reservasService = require('../reservas/reservas.service');

async function listar() {
  const registros = await prisma.interconsulta.findMany({ orderBy: { id: 'desc' } });
  return registros.map(mapInterconsulta);
}

function normalizarEspecialidad(valor) {
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function esMedicinaGeneralOFamiliar(especialidad) {
  if (!especialidad) return false;
  const codigo = normalizarEspecialidad(especialidad.codigo).replace(/[^a-z0-9]/g, '');
  const nombre = normalizarEspecialidad(especialidad.nombre);
  return ['mg', 'mf', 'medicinageneral', 'medicinafamiliar'].includes(codigo) || /\b(general|familiar)\b/.test(nombre);
}

async function listarReferencias(personaId, especialidadIds) {
  const registros = await prisma.interconsulta.findMany({
    where: {
      pacienteId: Number(personaId),
      especialidadId: { in: especialidadIds.map(Number) },
      estado: { in: ['pendiente', 'aceptada'] },
      reservasReferidas: { none: {} },
      solicitudesExtraReferidas: { none: {} },
    },
    include: {
      medico: { include: { especialidad: true } },
      especialidad: true,
    },
    orderBy: [{ fechaSolicitud: 'desc' }, { id: 'desc' }],
  });
  return registros
    .filter(i => esMedicinaGeneralOFamiliar(i.medico?.especialidad))
    .map(i => ({
      ...mapInterconsulta(i),
      itc_especialidad_nombre: i.especialidad.nombre,
      itc_medico_especialidad: i.medico.especialidad.nombre,
    }));
}

/**
 * `usuarioId` es el usuario autenticado que registra la interconsulta — se
 * resuelve contra `Medico.usuarioId` para dejar un FK real (`medicoId`),
 * además del nombre libre `medicoSolicitante` que ya existía. Cierra la
 * inconsistencia estructural: antes el médico solo se guardaba como string.
 */
async function crear({ itc_paciente_id, itc_paciente_nombre, itc_medico_solicitante, itc_especialidad_id, itc_motivo, itc_urgente, itc_reserva_id }, usuarioId) {
  const medico = usuarioId ? await prisma.medico.findFirst({ where: { usuarioId: Number(usuarioId) } }) : null;

  // La creación de la interconsulta y la actualización de la reserva de origen
  // (si existe) se ejecutan en una única transacción: si la reserva falla (no
  // existe, estado inválido, etc.) toda la operación se revierte y el error
  // se propaga como ApiError real — ya no se crea una interconsulta huérfana
  // mientras la reserva queda silenciosamente desincronizada.
  const creada = await prisma.$transaction(async (tx) => {
    const nueva = await tx.interconsulta.create({
      data: {
        pacienteId: itc_paciente_id ?? null,
        reservaId: itc_reserva_id ?? null,
        pacienteNombre: itc_paciente_nombre,
        medicoSolicitante: itc_medico_solicitante,
        medicoId: medico?.id ?? null,
        especialidadId: itc_especialidad_id,
        motivo: itc_motivo,
        urgente: !!itc_urgente,
        estado: 'pendiente',
        fechaSolicitud: new Date(),
      },
    });

    // Cierra el ciclo reserva → consulta: si esta interconsulta se originó en una
    // reserva de ficha, esa reserva queda marcada como atendida automáticamente,
    // como parte de la misma transacción.
    if (itc_reserva_id) {
      await reservasService.actualizarEstado(itc_reserva_id, { estado: 'atendida' }, tx);
    }

    return nueva;
  });

  return mapInterconsulta(creada);
}

async function actualizarGestion(id, { estado, respuesta }) {
  const existente = await prisma.interconsulta.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'interconsulta_no_encontrada', 'La interconsulta no existe');
  }

  const data = { estado };
  if (estado !== 'pendiente') {
    data.fechaRespuesta = new Date();
    data.respuesta = respuesta ?? null;
  }

  const actualizada = await prisma.interconsulta.update({ where: { id: Number(id) }, data });
  return mapInterconsulta(actualizada);
}

function mapInterconsulta(i) {
  return {
    itc_id: i.id,
    itc_paciente_id: i.pacienteId,
    itc_reserva_id: i.reservaId,
    itc_paciente_nombre: i.pacienteNombre,
    itc_medico_solicitante: i.medicoSolicitante,
    itc_medico_id: i.medicoId,
    itc_especialidad_id: i.especialidadId,
    itc_motivo: i.motivo,
    itc_urgente: i.urgente,
    itc_estado: i.estado,
    itc_fecha_solicitud: i.fechaSolicitud.toISOString().slice(0, 10),
    itc_fecha_respuesta: i.fechaRespuesta ? i.fechaRespuesta.toISOString().slice(0, 10) : undefined,
    itc_respuesta: i.respuesta ?? undefined,
  };
}

module.exports = { listar, listarReferencias, crear, actualizarGestion, mapInterconsulta };
