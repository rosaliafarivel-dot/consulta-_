const { sqlDeRegistro } = require('../../middleware/sql-sede');
const prisma = require('../../config/prisma-client');
const {
  invalido,
  noEncontrado,
  conflicto,
  texto,
  textoOpcional,
  entero,
  idEntero,
  aISODia,
  aISO,
  hoyISO,
} = require('../../utils/vehiculos');

// Estados en los que un vehículo puede quedar al cerrar su asignación.
const ESTADOS_AL_CERRAR = ['disponible', 'en_mantenimiento', 'fuera_de_servicio'];

const INCLUDE = {
  vehiculo: true,
  // La vista de asignaciones solo necesita estos datos. Seleccionar todas las
  // columnas del conductor hacía fallar la lista antes de aplicar migraciones
  // aditivas pendientes en instalaciones actualizadas por etapas.
  conductor: { select: { id: true, nombreCompleto: true, ci: true } },
};

function mapAsignacion(a) {
  return {
    asv_id: a.id,
    asv_vehiculo_id: a.vehiculoId,
    asv_conductor_id: a.conductorId,
    veh_placa: a.vehiculo.placa,
    veh_marca: a.vehiculo.marca,
    veh_modelo: a.vehiculo.modelo,
    cnd_nombre_completo: a.conductor.nombreCompleto,
    cnd_ci: a.conductor.ci,
    asv_fecha_inicio: aISO(a.fechaInicio),
    asv_fecha_fin: aISO(a.fechaFin),
    asv_estado: a.estado,
    asv_observaciones_inicio: a.observacionesInicio,
    asv_observaciones_cierre: a.observacionesCierre,
  };
}

/** Activas primero ('activa' < 'finalizada'), luego las más recientes. Tope de 200 como en el original. */
async function listar({ estado } = {}) {
  const where = estado ? { estado: String(estado) } : {};
  const filas = await prisma.asignacionVehiculo.findMany({
    where,
    include: INCLUDE,
    orderBy: [{ estado: 'asc' }, { fechaInicio: 'desc' }],
    take: 200,
  });
  return filas.map(mapAsignacion);
}

async function obtener(id) {
  const a = await prisma.asignacionVehiculo.findUnique({ where: { id: idEntero(id) }, include: INCLUDE });
  if (!a) throw noEncontrado('asignacion_no_encontrada', 'La asignación no existe');
  return mapAsignacion(a);
}

/**
 * HU-10: asigna un vehículo disponible a un conductor activo con licencia
 * vigente y sin otra asignación activa. Todo en una transacción con bloqueo de
 * las filas de vehículo y conductor (mismo orden siempre: vehículo → conductor).
 */
async function crear(entrada = {}, { usuarioId } = {}) {
  const vehiculoId = entero(entrada.asv_vehiculo_id, 'El vehículo', { min: 1 });
  const conductorId = entero(entrada.asv_conductor_id, 'El conductor', { min: 1 });
  const observaciones = textoOpcional(entrada.asv_observaciones_inicio);
  if (observaciones && observaciones.length > 500) throw invalido('Las observaciones no pueden superar 500 caracteres');

  const id = await prisma.$transaction(async (tx) => {
    const [vehiculo] = await sqlDeRegistro(tx, 'vehiculo', { id: vehiculoId }, () => tx.$queryRaw`SELECT veh_id, veh_placa, veh_estado FROM vehiculos WHERE veh_id = ${vehiculoId} FOR UPDATE`);
    if (!vehiculo) throw noEncontrado('vehiculo_no_encontrado', 'El vehículo seleccionado ya no existe');
    if (vehiculo.veh_estado !== 'disponible') {
      throw conflicto('vehiculo_no_disponible', 'El vehículo ya no está disponible para asignación');
    }

    const [conductor] = await sqlDeRegistro(tx, 'conductor', { id: conductorId }, () => tx.$queryRaw`SELECT cnd_id, cnd_estado, cnd_fecha_vencimiento_licencia FROM conductores WHERE cnd_id = ${conductorId} FOR UPDATE`);
    if (!conductor || conductor.cnd_estado !== 'activo') {
      throw conflicto('conductor_no_activo', 'El conductor seleccionado no está activo');
    }
    if (aISODia(conductor.cnd_fecha_vencimiento_licencia) < hoyISO()) {
      throw conflicto('licencia_vencida', 'La licencia del conductor está vencida');
    }

    const yaActiva = await tx.asignacionVehiculo.findFirst({
      where: { estado: 'activa', OR: [{ vehiculoId }, { conductorId }] },
      select: { id: true },
    });
    if (yaActiva) {
      throw conflicto('asignacion_activa_existente', 'El vehículo o el conductor ya tiene una asignación activa');
    }

    const creada = await tx.asignacionVehiculo.create({
      data: { vehiculoId, conductorId, observacionesInicio: observaciones },
    });
    await tx.vehiculo.update({ where: { id: vehiculoId }, data: { estado: 'asignado' } });
    return creada.id;
  });

  void usuarioId; // la auditoría transversal (middleware) ya registra quién hizo la mutación
  return obtener(id);
}

/**
 * Cierra la asignación y libera el vehículo en el estado elegido.
 * Regla añadida respecto al sistema PHP: no se cierra mientras haya una salida
 * en curso (quedaría una salida huérfana sin asignación activa).
 */
async function cerrar(id, entrada = {}) {
  const asignacionId = idEntero(id);
  const estadoVehiculo = texto(entrada.asv_estado_vehiculo);
  if (!ESTADOS_AL_CERRAR.includes(estadoVehiculo)) {
    throw invalido('Estado de vehículo no permitido al cerrar la asignación', 'estado_invalido');
  }
  const observaciones = textoOpcional(entrada.asv_observaciones_cierre);
  if (observaciones && observaciones.length > 500) throw invalido('Las observaciones no pueden superar 500 caracteres');

  await prisma.$transaction(async (tx) => {
    const [asignacion] = await sqlDeRegistro(tx, 'asignacionVehiculo', { id: asignacionId }, () => tx.$queryRaw`SELECT asv_id, asv_vehiculo_id, asv_estado FROM asignaciones_vehiculo WHERE asv_id = ${asignacionId} FOR UPDATE`);
    if (!asignacion) throw noEncontrado('asignacion_no_encontrada', 'La asignación ya no existe');
    if (asignacion.asv_estado !== 'activa') throw conflicto('asignacion_cerrada', 'Esta asignación ya fue cerrada');

    await sqlDeRegistro(tx, 'vehiculo', { id: asignacion.asv_vehiculo_id }, () => tx.$queryRaw`SELECT veh_id FROM vehiculos WHERE veh_id = ${asignacion.asv_vehiculo_id} FOR UPDATE`);

    const salidaEnCurso = await tx.salidaVehiculo.findFirst({
      where: { asignacionId, estado: 'en_curso' },
      select: { id: true },
    });
    if (salidaEnCurso) {
      throw conflicto('salida_en_curso', 'Registra primero la entrada de la salida en curso antes de cerrar la asignación');
    }

    await tx.asignacionVehiculo.update({
      where: { id: asignacionId },
      data: { estado: 'finalizada', fechaFin: new Date(), observacionesCierre: observaciones },
    });
    await tx.vehiculo.update({ where: { id: asignacion.asv_vehiculo_id }, data: { estado: estadoVehiculo } });
  });

  return obtener(asignacionId);
}

module.exports = { listar, obtener, crear, cerrar, ESTADOS_AL_CERRAR, mapAsignacion };
