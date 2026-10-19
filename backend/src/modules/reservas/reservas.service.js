const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const planificacionesService = require('../planificaciones/planificaciones.service');

const MODALIDADES = ['presencial', 'virtual'];

async function listar() {
  const registros = await prisma.reserva.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapReserva);
}

/**
 * Crea una reserva contra un bloque de `PlanificacionMedica` real (ver módulo
 * `planificaciones`) en vez de aceptar médico/fecha/hora/turno libres: la hora debe
 * caer dentro del rango planificado y alinear con la duración de cita del bloque, y
 * la modalidad (presencial/virtual) consume atómicamente su cupo correspondiente.
 */
async function crear({ ci, planificacionId, hora, modalidad, observaciones }) {
  if (!MODALIDADES.includes(modalidad)) {
    throw new ApiError(400, 'modalidad_invalida', `modalidad debe ser uno de: ${MODALIDADES.join(', ')}`);
  }

  // Titulares y beneficiarios son ahora la misma entidad, así que basta una
  // búsqueda. Reserva.personaId guarda SIEMPRE a quien se atiende (antes el
  // campo equivalente guardaba a veces al titular del paciente).
  const persona = await prisma.persona.findFirst({
    where: { numeroDocumento: ci },
    include: {
      afiliaciones: { where: { fechaFin: null } },
      relacionComoBeneficiario: {
        where: { fechaFin: null },
        include: { titular: { include: { afiliaciones: { where: { fechaFin: null } } } } },
      },
    },
  });
  if (!persona) {
    throw new ApiError(404, 'persona_no_encontrada', `No existe una persona con documento ${ci}`);
  }

  // Sin derechos vigentes no se agenda. La identidad no validada NO bloquea:
  // solo advierte en la cabecera de paciente.
  const afiliacionPropia = persona.afiliaciones[0] ?? null;
  const relacion = persona.relacionComoBeneficiario.find((r) => r.estado !== 'TERMINADA') ?? null;
  const afiliacionCobertura = afiliacionPropia ?? relacion?.titular?.afiliaciones?.[0] ?? null;
  if (afiliacionCobertura?.estado !== 'ACTIVA') {
    throw new ApiError(409, 'sin_derechos_vigentes',
      `${persona.nombres} ${persona.primerApellido} no tiene derechos vigentes`);
  }

  const bloque = await prisma.planificacionMedica.findUnique({ where: { id: Number(planificacionId) } });
  if (!bloque || bloque.estado !== 'activo') {
    throw new ApiError(404, 'planificacion_no_encontrada', 'El bloque de planificación no existe o no está activo');
  }

  const horasValidas = planificacionesService.generarHoras(bloque.horaInicio, bloque.horaFin, bloque.duracionCitaMinutos);
  if (!horasValidas.includes(hora)) {
    throw new ApiError(400, 'hora_invalida', 'La hora no corresponde a un turno válido de ese bloque planificado');
  }

  const ausencia = await prisma.ausencia.findFirst({
    where: { medicoId: bloque.medicoId, fechaDesde: { lte: bloque.fecha }, fechaHasta: { gte: bloque.fecha } },
  });
  if (ausencia) {
    throw new ApiError(409, 'medico_ausente', 'El médico tiene una ausencia registrada en esa fecha');
  }

  const turno = planificacionesService.turnoDeHora(hora);

  let creada;
  try {
    creada = await prisma.$transaction(async (tx) => {
      // Reserva atómica del cupo de la modalidad elegida (lanza 409 si no queda cupo).
      await planificacionesService.reservarCupo(tx, bloque.id, modalidad);

      return tx.reserva.create({
        data: {
          personaId: persona.id,
          medicoId: bloque.medicoId,
          consultorioId: bloque.consultorioId,
          especialidadId: bloque.especialidadId,
          establecimientoId: bloque.establecimientoId,
          planificacionId: bloque.id,
          modalidad,
          fecha: bloque.fecha,
          hora,
          turno,
          estado: 'confirmada',
          canal: 'ventanilla',
          observaciones: observaciones ?? '',
        },
      });
    });
  } catch (err) {
    // Red de seguridad de la restricción única (rsr_medico_id, rsr_fecha, rsr_hora):
    // dos creaciones simultáneas para el mismo horario exacto pueden pasar ambas la
    // validación de cupo (que es por modalidad, no por minuto exacto); la BD rechaza
    // la segunda con P2002 y la convertimos en un 409 limpio.
    if (err && err.code === 'P2002') {
      throw new ApiError(409, 'horario_ocupado', 'Ese horario ya está reservado');
    }
    throw err;
  }

  return mapReserva(creada);
}

const ESTADOS_VALIDOS = ['pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio'];

/**
 * `tx` opcional: cliente de transacción Prisma (`prisma.$transaction(async (tx) => ...)`).
 * Permite que llamadores (p.ej. interconsultas.service) hagan participar esta
 * actualización en su propia transacción, en vez de ejecutarla como operación
 * aislada que podría quedar inconsistente con la operación que la originó.
 */
async function actualizarEstado(id, { estado, motivoInasistencia, motivoNoAsignada }, tx = prisma) {
  if (!ESTADOS_VALIDOS.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}`);
  }
  const actual = await tx.reserva.findUnique({ where: { id: Number(id) } });
  if (!actual) {
    throw new ApiError(404, 'reserva_no_encontrada', 'La reserva no existe');
  }

  const actualizada = await tx.reserva.update({
    where: { id: Number(id) },
    data: {
      estado,
      motivoInasistencia: estado === 'no_asistio' ? (motivoInasistencia ?? actual.motivoInasistencia ?? null) : null,
      motivoNoAsignada: estado === 'cancelada' ? (motivoNoAsignada ?? actual.motivoNoAsignada ?? null) : null,
    },
  });

  // Libera el cupo del bloque planificado solo al cancelar (una reserva "no_asistio"
  // sigue habiendo ocupado un cupo real que ya no puede reasignarse retroactivamente).
  if (estado === 'cancelada' && actual.estado !== 'cancelada' && actual.planificacionId) {
    await planificacionesService.liberarCupo(tx, actual.planificacionId, actual.modalidad);
  }

  return mapReserva(actualizada);
}

function mapReserva(r) {
  return {
    rsr_id: r.id,
    rsr_persona_id: r.personaId,
    rsr_medico_id: r.medicoId,
    rsr_consultorio_id: r.consultorioId,
    rsr_especialidad_id: r.especialidadId,
    rsr_establecimiento_id: r.establecimientoId,
    rsr_planificacion_id: r.planificacionId,
    rsr_modalidad: r.modalidad,
    rsr_fecha: r.fecha.toISOString().slice(0, 10),
    rsr_hora: r.hora,
    rsr_turno: r.turno,
    rsr_estado: r.estado,
    rsr_canal: r.canal,
    rsr_observaciones: r.observaciones,
    rsr_creado_en: r.creadoEn.toISOString(),
    rsr_motivo_inasistencia: r.motivoInasistencia,
    rsr_motivo_no_asignada: r.motivoNoAsignada,
  };
}

module.exports = { listar, crear, actualizarEstado, mapReserva };
