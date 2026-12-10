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

  const ambulancia = await prisma.ambulancia.findUnique({ where: { id: Number(ambulanciaId) }, include: { vehiculo: true } });
  if (!ambulancia) throw new ApiError(404, 'ambulancia_no_encontrada', 'La ambulancia no existe');

  const creado = await prisma.$transaction(async (tx) => {
    // Alinear el despacho con Flotas. Una ambulancia vinculada a un vehículo
    // fuera de servicio o en taller no puede salir, aunque su ficha diga disponible.
    if (ambulancia.vehiculo) {
      const [vehiculo] = await tx.$queryRaw`SELECT veh_id, veh_estado FROM vehiculos WHERE veh_id = ${ambulancia.vehiculo.id} FOR UPDATE`;
      if (!vehiculo || vehiculo.veh_estado !== 'disponible') {
        throw new ApiError(409, 'vehiculo_no_disponible', 'El vehículo está asignado, en mantenimiento o fuera de servicio');
      }
    }
    if (personalId) {
      await tx.$queryRaw`SELECT pam_id FROM personal_ambulancia WHERE pam_id = ${Number(personalId)} FOR UPDATE`;
      const personal = await tx.personalAmbulancia.findUnique({ where: { id: Number(personalId) } });
      if (!personal || personal.estado !== 'activo') throw new ApiError(409, 'personal_no_disponible', 'El personal seleccionado no está activo');
      const ocupado = await tx.servicioAmbulancia.findFirst({ where: { personalId: Number(personalId), estado: 'en_curso' }, select: { id: true } });
      if (ocupado) throw new ApiError(409, 'personal_no_disponible', 'El personal seleccionado ya está en otro servicio');
    }
    // Reserva atómica: si dos despachos concurrentes apuntan a la misma ambulancia,
    // solo uno gana (count === 1); el otro aborta antes de crear el servicio.
    const reserva = await tx.ambulancia.updateMany({
      where: { id: ambulancia.id, estado: 'disponible' },
      data: { estado: 'en_servicio' },
    });
    if (reserva.count === 0) {
      throw new ApiError(409, 'ambulancia_no_disponible', 'La ambulancia ya está en servicio o no está disponible');
    }
    if (ambulancia.vehiculo) {
      await tx.vehiculo.update({ where: { id: ambulancia.vehiculo.id }, data: { estado: 'asignado' } });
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
    const ambulancia = await tx.ambulancia.findUnique({ where: { id: servicio.ambulanciaId }, select: { vehiculoId: true } });
    if (ambulancia?.vehiculoId) await tx.vehiculo.updateMany({ where: { id: ambulancia.vehiculoId, estado: 'asignado' }, data: { estado: 'disponible' } });
    return tx.servicioAmbulancia.findUnique({ where: { id: servicio.id }, include: { ambulancia: true, personal: true } });
  });
  return mapServicio(actualizado);
}

async function cancelar(id, { motivo, usuarioId } = {}) {
  const servicio = await prisma.servicioAmbulancia.findUnique({ where: { id: Number(id) } });
  if (!servicio) throw new ApiError(404, 'servicio_no_encontrado', 'El servicio no existe');
  if (servicio.estado !== 'en_curso') {
    throw new ApiError(409, 'estado_invalido', 'Solo un servicio en curso puede cancelarse');
  }
  const actualizado = await prisma.$transaction(async (tx) => {
    const transicion = await tx.servicioAmbulancia.updateMany({
      where: { id: servicio.id, estado: 'en_curso' },
      data: {
        estado: 'cancelado',
        observaciones: [servicio.observaciones, `Cancelado${motivo ? ` por: ${String(motivo).trim()}` : ''}${usuarioId ? ` (usuario ${usuarioId})` : ''} el ${new Date().toISOString()}`].filter(Boolean).join('\n'),
      },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'Solo un servicio en curso puede cancelarse');
    }
    await tx.ambulancia.updateMany({ where: { id: servicio.ambulanciaId, estado: 'en_servicio' }, data: { estado: 'disponible' } });
    const ambulancia = await tx.ambulancia.findUnique({ where: { id: servicio.ambulanciaId }, select: { vehiculoId: true } });
    if (ambulancia?.vehiculoId) await tx.vehiculo.updateMany({ where: { id: ambulancia.vehiculoId, estado: 'asignado' }, data: { estado: 'disponible' } });
    return tx.servicioAmbulancia.findUnique({ where: { id: servicio.id }, include: { ambulancia: true, personal: true } });
  });
  return mapServicio(actualizado);
}

function mapServicio(s) {
  return {
    sva_id: s.id,
    sva_ambulancia_id: s.ambulanciaId,
    sva_vehiculo_id: s.ambulancia?.vehiculoId ?? null,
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
