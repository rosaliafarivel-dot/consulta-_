const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const TIPOS_SERVICIO = ['emergencia', 'traslado_interhospitalario', 'traslado_programado', 'otro'];
const ESTADOS = ['en_curso', 'completado', 'cancelado'];

async function listar({ ambulanciaId, estado } = {}) {
  const registros = await prisma.servicioAmbulancia.findMany({
    where: {
      ambulanciaId: ambulanciaId ? Number(ambulanciaId) : undefined,
      estado: estado ?? undefined,
    },
    include: { ambulancia: true, personal: true },
    orderBy: { id: 'desc' },
  });
  return registros.map(mapServicio);
}

/**
 * Registra la salida de una ambulancia a un servicio real (emergencia atendida,
 * traslado, etc.) — antes Ambulancias no dejaba ningún rastro de a qué paciente
 * atendió cada unidad, solo existía como catálogo de flota/personal/horario.
 * Reserva la ambulancia atómicamente (disponible → en_servicio) para evitar que
 * dos servicios concurrentes despachen la misma unidad.
 */
async function crear({ ambulanciaId, personalId, tipoServicio, paciente, ci, triajeId, origen, destino, observaciones }) {
  if (!ambulanciaId) throw new ApiError(400, 'ambulancia_requerida', 'La ambulancia es obligatoria');
  if (!tipoServicio || !TIPOS_SERVICIO.includes(tipoServicio)) {
    throw new ApiError(400, 'tipo_servicio_invalido', `tipoServicio debe ser uno de: ${TIPOS_SERVICIO.join(', ')}`);
  }
  if (!paciente || !String(paciente).trim()) throw new ApiError(400, 'paciente_requerido', 'El paciente/motivo es obligatorio');
  if (!origen || !String(origen).trim()) throw new ApiError(400, 'origen_requerido', 'El origen es obligatorio');
  if (!destino || !String(destino).trim()) throw new ApiError(400, 'destino_requerido', 'El destino es obligatorio');

  const ambulancia = await prisma.ambulancia.findUnique({ where: { id: Number(ambulanciaId) } });
  if (!ambulancia) throw new ApiError(404, 'ambulancia_no_encontrada', 'La ambulancia no existe');

  const creado = await prisma.$transaction(async (tx) => {
    // Reserva atómica: si dos despachos concurrentes apuntan a la misma ambulancia,
    // solo uno gana (count === 1); el otro aborta antes de crear el servicio.
    const reserva = await tx.ambulancia.updateMany({
      where: { id: ambulancia.id, estado: 'disponible' },
      data: { estado: 'en_servicio' },
    });
    if (reserva.count === 0) {
      throw new ApiError(409, 'ambulancia_no_disponible', 'La ambulancia ya está en servicio o no está disponible');
    }
    return tx.servicioAmbulancia.create({
      data: {
        ambulanciaId: ambulancia.id,
        personalId: personalId ?? null,
        tipoServicio,
        paciente: String(paciente).trim(),
        ci: ci ? String(ci).trim() : null,
        triajeId: triajeId ?? null,
        origen: String(origen).trim(),
        destino: String(destino).trim(),
        observaciones: observaciones ?? null,
        estado: 'en_curso',
      },
      include: { ambulancia: true, personal: true },
    });
  });
  return mapServicio(creado);
}

/** Cierra el servicio (llegada real) y libera la ambulancia de vuelta a disponible. */
async function finalizar(id, { observaciones } = {}) {
  const servicio = await prisma.servicioAmbulancia.findUnique({ where: { id: Number(id) } });
  if (!servicio) throw new ApiError(404, 'servicio_no_encontrado', 'El servicio no existe');
  if (servicio.estado !== 'en_curso') {
    throw new ApiError(409, 'estado_invalido', 'Solo un servicio en curso puede finalizarse');
  }

  const actualizado = await prisma.$transaction(async (tx) => {
    const transicion = await tx.servicioAmbulancia.updateMany({
      where: { id: servicio.id, estado: 'en_curso' },
      data: { estado: 'completado', fechaLlegada: new Date(), observaciones: observaciones ?? servicio.observaciones },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'Solo un servicio en curso puede finalizarse');
    }
    // Libera la ambulancia solo si sigue en_servicio (pudo pasarse a mantenimiento
    // independientemente mientras tanto — no forzamos ese caso).
    await tx.ambulancia.updateMany({ where: { id: servicio.ambulanciaId, estado: 'en_servicio' }, data: { estado: 'disponible' } });
    return tx.servicioAmbulancia.findUnique({ where: { id: servicio.id }, include: { ambulancia: true, personal: true } });
  });
  return mapServicio(actualizado);
}

async function cancelar(id, motivo) {
  const servicio = await prisma.servicioAmbulancia.findUnique({ where: { id: Number(id) } });
  if (!servicio) throw new ApiError(404, 'servicio_no_encontrado', 'El servicio no existe');
  if (servicio.estado !== 'en_curso') {
    throw new ApiError(409, 'estado_invalido', 'Solo un servicio en curso puede cancelarse');
  }
  const actualizado = await prisma.$transaction(async (tx) => {
    const transicion = await tx.servicioAmbulancia.updateMany({
      where: { id: servicio.id, estado: 'en_curso' },
      data: { estado: 'cancelado', observaciones: motivo ? `Cancelado: ${motivo}` : servicio.observaciones },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'Solo un servicio en curso puede cancelarse');
    }
    await tx.ambulancia.updateMany({ where: { id: servicio.ambulanciaId, estado: 'en_servicio' }, data: { estado: 'disponible' } });
    return tx.servicioAmbulancia.findUnique({ where: { id: servicio.id }, include: { ambulancia: true, personal: true } });
  });
  return mapServicio(actualizado);
}

function mapServicio(s) {
  return {
    sva_id: s.id,
    sva_ambulancia_id: s.ambulanciaId,
    sva_ambulancia_placa: s.ambulancia?.placa ?? null,
    sva_personal_id: s.personalId,
    sva_personal_nombre: s.personal ? `${s.personal.nombre} ${s.personal.apellidoPaterno}` : null,
    sva_tipo_servicio: s.tipoServicio,
    sva_paciente: s.paciente,
    sva_ci: s.ci,
    sva_triaje_id: s.triajeId,
    sva_origen: s.origen,
    sva_destino: s.destino,
    sva_fecha_salida: s.fechaSalida.toISOString(),
    sva_fecha_llegada: s.fechaLlegada ? s.fechaLlegada.toISOString() : null,
    sva_estado: s.estado,
    sva_observaciones: s.observaciones,
  };
}

module.exports = { listar, crear, finalizar, cancelar, TIPOS_SERVICIO, ESTADOS };
