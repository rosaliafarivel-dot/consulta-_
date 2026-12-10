const { sqlDeRegistro } = require('../../middleware/sql-sede');
const prisma = require('../../config/prisma-client');
const {
  invalido,
  noEncontrado,
  conflicto,
  texto,
  textoOpcional,
  textoRequerido,
  entero,
  decimalNoNegativo,
  idEntero,
  aISO,
  formatoKm,
} = require('../../utils/vehiculos');

const SELECT_SALIDA = {
  id: true,
  asignacionId: true,
  fechaHoraSalida: true,
  kilometrajeSalida: true,
  destino: true,
  motivo: true,
  unidadSolicitante: true,
  nombreAutoriza: true,
  valeCombustible: true,
  litrosCombustible: true,
  observaciones: true,
  estado: true,
  asignacion: {
    select: {
      vehiculoId: true,
      conductorId: true,
      vehiculo: { select: { id: true, placa: true, marca: true, modelo: true } },
      conductor: { select: { id: true, nombreCompleto: true, categoriaLicencia: true } },
    },
  },
  entrada: { select: { fechaHoraEntrada: true, kilometrajeEntrada: true, observaciones: true } },
};

function mapSalida(s) {
  const entrada = s.entrada;
  return {
    slv_id: s.id,
    slv_asignacion_id: s.asignacionId,
    slv_vehiculo_id: s.asignacion.vehiculoId,
    slv_conductor_id: s.asignacion.conductorId,
    veh_placa: s.asignacion.vehiculo.placa,
    veh_marca: s.asignacion.vehiculo.marca,
    veh_modelo: s.asignacion.vehiculo.modelo,
    cnd_nombre_completo: s.asignacion.conductor.nombreCompleto,
    cnd_categoria_licencia: s.asignacion.conductor.categoriaLicencia,
    slv_fecha_hora_salida: aISO(s.fechaHoraSalida),
    slv_kilometraje_salida: s.kilometrajeSalida,
    slv_destino: s.destino,
    slv_motivo: s.motivo,
    slv_unidad_solicitante: s.unidadSolicitante,
    slv_nombre_autoriza: s.nombreAutoriza,
    slv_vale_combustible: s.valeCombustible,
    slv_litros_combustible: s.litrosCombustible === null || s.litrosCombustible === undefined ? null : Number(s.litrosCombustible),
    slv_observaciones: s.observaciones,
    slv_estado: s.estado,
    etv_fecha_hora_entrada: entrada ? aISO(entrada.fechaHoraEntrada) : null,
    etv_kilometraje_entrada: entrada ? entrada.kilometrajeEntrada : null,
    etv_observaciones: entrada ? entrada.observaciones : null,
    slv_total_km: entrada ? entrada.kilometrajeEntrada - s.kilometrajeSalida : null,
  };
}

/** En curso primero ('en_curso' < 'finalizada'), luego las más recientes; tope 200 como el original. */
async function listar({ estado } = {}) {
  const where = estado ? { estado: String(estado) } : {};
  const filas = await prisma.salidaVehiculo.findMany({
    where,
    select: SELECT_SALIDA,
    orderBy: [{ estado: 'asc' }, { fechaHoraSalida: 'desc' }],
    take: 200,
  });
  return filas.map(mapSalida);
}

async function obtener(id) {
  const s = await prisma.salidaVehiculo.findUnique({ where: { id: idEntero(id) }, select: SELECT_SALIDA });
  if (!s) throw noEncontrado('salida_no_encontrada', 'La salida no existe');
  return mapSalida(s);
}

/** Asignaciones activas sin salida en curso: las que se pueden mandar a una salida (HU-13). */
async function asignacionesDisponibles() {
  const filas = await prisma.asignacionVehiculo.findMany({
    where: { estado: 'activa', salidas: { none: { estado: 'en_curso' } } },
    select: {
      id: true,
      vehiculo: { select: { placa: true, marca: true, modelo: true, kilometraje: true } },
      conductor: { select: { nombreCompleto: true } },
    },
    orderBy: { vehiculo: { placa: 'asc' } },
  });
  return filas.map((a) => ({
    asv_id: a.id,
    veh_placa: a.vehiculo.placa,
    veh_marca: a.vehiculo.marca,
    veh_modelo: a.vehiculo.modelo,
    veh_kilometraje: a.vehiculo.kilometraje,
    cnd_nombre_completo: a.conductor.nombreCompleto,
  }));
}

/**
 * HU-13: registra la salida de un vehículo por su asignación activa.
 * Reglas: una salida en curso por asignación y el km de salida no puede ser
 * menor al km actual del vehículo.
 */
async function crear(entrada = {}, { usuarioId }) {
  const asignacionId = entero(entrada.slv_asignacion_id, 'La asignación', { min: 1 });
  const kilometrajeSalida = entero(entrada.slv_kilometraje_salida, 'El kilometraje de salida');
  const destino = textoRequerido(entrada.slv_destino, 'El destino');
  const motivo = textoRequerido(entrada.slv_motivo, 'El motivo');
  const observaciones = textoOpcional(entrada.slv_observaciones);
  if (observaciones && observaciones.length > 500) throw invalido('Las observaciones no pueden superar 500 caracteres');
  const litros = texto(entrada.slv_litros_combustible) === ''
    ? null
    : decimalNoNegativo(entrada.slv_litros_combustible, 'Los litros de combustible');

  const id = await prisma.$transaction(async (tx) => {
    const [asignacion] = await sqlDeRegistro(tx, 'asignacionVehiculo', { id: asignacionId }, () => tx.$queryRaw`SELECT asv_id, asv_vehiculo_id, asv_estado FROM asignaciones_vehiculo WHERE asv_id = ${asignacionId} FOR UPDATE`);
    if (!asignacion) throw noEncontrado('asignacion_no_encontrada', 'La asignación seleccionada ya no existe');
    if (asignacion.asv_estado !== 'activa') throw conflicto('asignacion_no_activa', 'Esta asignación ya no está activa');

    const [vehiculo] = await sqlDeRegistro(tx, 'vehiculo', { id: asignacion.asv_vehiculo_id }, () => tx.$queryRaw`SELECT veh_id, veh_kilometraje FROM vehiculos WHERE veh_id = ${asignacion.asv_vehiculo_id} FOR UPDATE`);
    if (kilometrajeSalida < vehiculo.veh_kilometraje) {
      throw invalido(
        `El kilometraje de salida no puede ser menor al kilometraje actual del vehículo (${formatoKm(vehiculo.veh_kilometraje)} km)`,
        'kilometraje_invalido',
      );
    }

    const enCurso = await tx.salidaVehiculo.findFirst({ where: { asignacionId, estado: 'en_curso' }, select: { id: true } });
    if (enCurso) throw conflicto('salida_en_curso', 'Este vehículo ya tiene una salida en curso');

    const creada = await tx.salidaVehiculo.create({
      data: {
        asignacionId,
        kilometrajeSalida,
        destino,
        motivo,
        unidadSolicitante: textoOpcional(entrada.slv_unidad_solicitante),
        nombreAutoriza: textoOpcional(entrada.slv_nombre_autoriza),
        valeCombustible: textoOpcional(entrada.slv_vale_combustible),
        litrosCombustible: litros,
        observaciones,
        usuarioRegistroId: Number(usuarioId),
      },
      select: { id: true },
    });
    return creada.id;
  });

  return obtener(id);
}

/**
 * HU-14: registra la entrada (retorno) que cierra la salida en curso. El km de
 * entrada no puede ser menor al de salida; actualiza el km del vehículo sin
 * dejarlo nunca por debajo del que ya tenía.
 */
async function registrarEntrada(id, entrada = {}, { usuarioId }) {
  const salidaId = idEntero(id);
  const kilometrajeEntrada = entero(entrada.etv_kilometraje_entrada, 'El kilometraje de entrada');
  const observaciones = textoOpcional(entrada.etv_observaciones);
  if (observaciones && observaciones.length > 500) throw invalido('Las observaciones no pueden superar 500 caracteres');

  await prisma.$transaction(async (tx) => {
    const [salida] = await sqlDeRegistro(tx, 'salidaVehiculo', { id: salidaId }, () => tx.$queryRaw`SELECT slv_id, slv_estado, slv_kilometraje_salida, slv_asignacion_id FROM salidas_vehiculo WHERE slv_id = ${salidaId} FOR UPDATE`);
    if (!salida) throw noEncontrado('salida_no_encontrada', 'La salida seleccionada ya no existe');
    if (salida.slv_estado !== 'en_curso') throw conflicto('salida_cerrada', 'Esta salida ya fue cerrada con una entrada');
    if (kilometrajeEntrada < salida.slv_kilometraje_salida) {
      throw invalido(
        `El kilometraje de entrada no puede ser menor al de salida (${formatoKm(salida.slv_kilometraje_salida)} km)`,
        'kilometraje_invalido',
      );
    }

    const [asignacion] = await sqlDeRegistro(tx, 'asignacionVehiculo', { id: salida.slv_asignacion_id }, () => tx.$queryRaw`SELECT asv_vehiculo_id FROM asignaciones_vehiculo WHERE asv_id = ${salida.slv_asignacion_id}`);
    const [vehiculo] = await sqlDeRegistro(tx, 'vehiculo', { id: asignacion.asv_vehiculo_id }, () => tx.$queryRaw`SELECT veh_id, veh_kilometraje FROM vehiculos WHERE veh_id = ${asignacion.asv_vehiculo_id} FOR UPDATE`);

    await tx.entradaVehiculo.create({
      data: { salidaId, kilometrajeEntrada, observaciones, usuarioRegistroId: Number(usuarioId) },
      select: { id: true },
    });
    await tx.salidaVehiculo.update({ where: { id: salidaId }, data: { estado: 'finalizada' }, select: { id: true } });
    await tx.vehiculo.update({
      where: { id: vehiculo.veh_id },
      data: { kilometraje: Math.max(vehiculo.veh_kilometraje, kilometrajeEntrada) },
      select: { id: true },
    });
  });

  return obtener(salidaId);
}

module.exports = { listar, obtener, asignacionesDisponibles, crear, registrarEntrada, mapSalida };
