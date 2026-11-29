const { sqlDeRegistro } = require('../../middleware/sql-sede');
const prisma = require('../../config/prisma-client');
const {
  invalido, noEncontrado, conflicto,
  texto, textoOpcional, textoRequerido, entero, decimalNoNegativo, idEntero, aISO, formatoKm,
} = require('../../utils/vehiculos');

const TIPOS_MANTENIMIENTO = ['preventivo', 'correctivo'];
// Estados en que puede quedar el vehículo al cerrar (no tiene sentido 'asignado' ni 'en_mantenimiento').
const ESTADOS_AL_CERRAR = ['disponible', 'fuera_de_servicio'];
// HU-29: un mantenimiento abierto hace más de este número de días se considera prolongado.
const DIAS_PROLONGADO = 15;
const MS_DIA = 24 * 60 * 60 * 1000;

const num = (d) => (d === null || d === undefined ? null : Number(d));
const redondear = (n) => Math.round(n * 100) / 100;

function diasAbierto(m, ahora = new Date()) {
  if (m.estado !== 'en_proceso') return null;
  return Math.max(0, Math.floor((ahora.getTime() - new Date(m.fechaIngreso).getTime()) / MS_DIA));
}

function costoRepuestos(lineas = []) {
  return redondear(lineas.reduce((acc, l) => acc + l.cantidad * Number(l.costoUnitarioMomento), 0));
}

function mapMantenimiento(m) {
  const repuestos = costoRepuestos(m.repuestos);
  const manoObra = num(m.costoManoObra);
  const dias = diasAbierto(m);
  return {
    mtv_id: m.id,
    mtv_vehiculo_id: m.vehiculoId,
    veh_placa: m.vehiculo.placa,
    veh_marca: m.vehiculo.marca,
    veh_modelo: m.vehiculo.modelo,
    mtv_taller_id: m.tallerId,
    tlv_nombre: m.taller.nombre,
    mtv_tipo: m.tipo,
    mtv_descripcion: m.descripcion,
    mtv_fecha_ingreso: aISO(m.fechaIngreso),
    mtv_kilometraje_ingreso: m.kilometrajeIngreso,
    mtv_fecha_salida: aISO(m.fechaSalida),
    mtv_estado: m.estado,
    mtv_costo_mano_obra: manoObra,
    mtv_costo_repuestos: repuestos,
    mtv_costo_total: redondear(repuestos + (manoObra ?? 0)),
    mtv_dias_abierto: dias,
    mtv_prolongado: dias !== null && dias >= DIAS_PROLONGADO,
  };
}

const INCLUDE_LISTA = { vehiculo: true, taller: true, repuestos: true };

async function listar({ estado, vehiculoId } = {}) {
  const where = {};
  if (estado) where.estado = String(estado);
  if (vehiculoId) where.vehiculoId = idEntero(vehiculoId, 'El vehículo');
  // 'en_proceso' < 'finalizado': los abiertos primero, luego los más recientes.
  const filas = await prisma.mantenimiento.findMany({
    where,
    include: INCLUDE_LISTA,
    orderBy: [{ estado: 'asc' }, { fechaIngreso: 'desc' }],
    take: 200,
  });
  return filas.map(mapMantenimiento);
}

/** Detalle con las líneas de repuestos y quién las registró. */
async function obtener(id) {
  const m = await prisma.mantenimiento.findUnique({
    where: { id: idEntero(id) },
    include: { vehiculo: true, taller: true, repuestos: { include: { repuesto: true }, orderBy: { creadoEn: 'desc' } } },
  });
  if (!m) throw noEncontrado('mantenimiento_no_encontrado', 'El mantenimiento no existe');

  const ids = [...new Set([m.usuarioRegistroId, ...m.repuestos.map((l) => l.usuarioRegistroId)])];
  const usuarios = await prisma.usuario.findMany({ where: { id: { in: ids } }, select: { id: true, nombre: true, apellido: true } });
  const nombre = (uid) => {
    const u = usuarios.find((x) => x.id === uid);
    return u ? `${u.nombre} ${u.apellido}` : null;
  };

  return {
    ...mapMantenimiento(m),
    registrado_por: nombre(m.usuarioRegistroId),
    repuestos: m.repuestos.map((l) => ({
      rpv_id: l.repuestoId,
      rpv_codigo: l.repuesto.codigo,
      rpv_nombre: l.repuesto.nombre,
      mrv_cantidad: l.cantidad,
      mrv_costo_unitario_momento: Number(l.costoUnitarioMomento),
      mrv_costo_linea: redondear(l.cantidad * Number(l.costoUnitarioMomento)),
      mrv_creado_en: aISO(l.creadoEn),
      registrado_por: nombre(l.usuarioRegistroId),
    })),
  };
}

/**
 * Vehículos que pueden entrar a mantenimiento: disponibles, fuera de servicio, y los que
 * quedaron 'en_mantenimiento' sin un mantenimiento abierto (p. ej. al cerrar una asignación).
 */
async function vehiculosDisponibles() {
  const filas = await prisma.vehiculo.findMany({
    where: {
      OR: [
        { estado: { in: ['disponible', 'fuera_de_servicio'] } },
        { estado: 'en_mantenimiento', mantenimientos: { none: { estado: 'en_proceso' } } },
      ],
    },
    orderBy: { placa: 'asc' },
  });
  return filas.map((v) => ({
    veh_id: v.id, veh_placa: v.placa, veh_marca: v.marca, veh_modelo: v.modelo,
    veh_kilometraje: v.kilometraje, veh_estado: v.estado,
  }));
}

/**
 * HU-18: ingreso de un vehículo a mantenimiento. El vehículo no puede estar asignado ni tener otro
 * mantenimiento abierto, y el km de ingreso no puede ser menor al km actual (se actualiza el del vehículo).
 */
async function crear(entrada = {}, { usuarioId }) {
  const vehiculoId = entero(entrada.mtv_vehiculo_id, 'El vehículo', { min: 1 });
  const tallerId = entero(entrada.mtv_taller_id, 'El taller', { min: 1 });
  const tipo = texto(entrada.mtv_tipo);
  if (!TIPOS_MANTENIMIENTO.includes(tipo)) throw invalido('Selecciona un tipo de mantenimiento válido');
  const descripcion = textoRequerido(entrada.mtv_descripcion, 'La descripción');
  if (descripcion.length > 1000) throw invalido('La descripción no puede superar 1000 caracteres');
  const kilometrajeIngreso = entero(entrada.mtv_kilometraje_ingreso, 'El kilometraje de ingreso');

  const id = await prisma.$transaction(async (tx) => {
    const [vehiculo] = await sqlDeRegistro(tx, 'vehiculo', { id: vehiculoId }, () => tx.$queryRaw`SELECT veh_id, veh_estado, veh_kilometraje FROM vehiculos WHERE veh_id = ${vehiculoId} FOR UPDATE`);
    if (!vehiculo) throw noEncontrado('vehiculo_no_encontrado', 'El vehículo seleccionado ya no existe');
    if (vehiculo.veh_estado === 'asignado') {
      throw conflicto('vehiculo_asignado', 'Este vehículo tiene una asignación activa; no puede entrar a mantenimiento');
    }
    const abierto = await tx.mantenimiento.findFirst({ where: { vehiculoId, estado: 'en_proceso' }, select: { id: true } });
    if (abierto) throw conflicto('mantenimiento_en_curso', 'Este vehículo ya está en mantenimiento');

    const taller = await tx.taller.findUnique({ where: { id: tallerId } });
    if (!taller) throw noEncontrado('taller_no_encontrado', 'El taller seleccionado ya no existe');
    if (taller.estado !== 'activo') throw conflicto('taller_inactivo', 'El taller seleccionado está inactivo');

    if (kilometrajeIngreso < vehiculo.veh_kilometraje) {
      throw invalido(
        `El kilometraje de ingreso no puede ser menor al kilometraje actual del vehículo (${formatoKm(vehiculo.veh_kilometraje)} km)`,
        'kilometraje_invalido',
      );
    }

    const creado = await tx.mantenimiento.create({
      data: { vehiculoId, tallerId, tipo, descripcion, kilometrajeIngreso, usuarioRegistroId: Number(usuarioId) },
    });
    await tx.vehiculo.update({ where: { id: vehiculoId }, data: { estado: 'en_mantenimiento', kilometraje: kilometrajeIngreso } });
    return creado.id;
  });

  return obtener(id);
}

/**
 * HU-19: registra un repuesto usado y descuenta su stock. Reglas: el mantenimiento debe estar en
 * proceso; el repuesto, activo y con stock suficiente; y un repuesto sólo entra una vez por mantenimiento.
 * El costo unitario se congela al momento del registro.
 */
async function registrarRepuesto(id, entrada = {}, { usuarioId }) {
  const mantenimientoId = idEntero(id);
  const repuestoId = entero(entrada.rpv_id, 'El repuesto', { min: 1 });
  const cantidad = entero(entrada.mrv_cantidad, 'La cantidad', { min: 1 });

  await prisma.$transaction(async (tx) => {
    const [mant] = await sqlDeRegistro(tx, 'mantenimiento', { id: mantenimientoId }, () => tx.$queryRaw`SELECT mtv_id, mtv_estado FROM mantenimientos WHERE mtv_id = ${mantenimientoId} FOR UPDATE`);
    if (!mant) throw noEncontrado('mantenimiento_no_encontrado', 'El mantenimiento seleccionado ya no existe');
    if (mant.mtv_estado !== 'en_proceso') {
      throw conflicto('mantenimiento_cerrado', 'Este mantenimiento ya fue finalizado; no se le pueden agregar repuestos');
    }

    const [rep] = await sqlDeRegistro(tx, 'repuesto', { id: repuestoId }, () => tx.$queryRaw`SELECT rpv_id, rpv_nombre, rpv_stock_actual, rpv_costo_unitario, rpv_estado FROM repuestos WHERE rpv_id = ${repuestoId} FOR UPDATE`);
    if (!rep) throw noEncontrado('repuesto_no_encontrado', 'El repuesto seleccionado ya no existe');
    if (rep.rpv_estado !== 'activo') throw conflicto('repuesto_inactivo', 'Este repuesto está inactivo');
    if (cantidad > rep.rpv_stock_actual) {
      throw conflicto('stock_insuficiente', `No hay suficiente stock de "${rep.rpv_nombre}" (disponible: ${rep.rpv_stock_actual})`);
    }

    const existente = await tx.mantenimientoRepuesto.findUnique({
      where: { mantenimientoId_repuestoId: { mantenimientoId, repuestoId } },
      select: { repuestoId: true },
    });
    if (existente) throw conflicto('repuesto_duplicado', 'Este repuesto ya fue registrado en este mantenimiento');

    await tx.mantenimientoRepuesto.create({
      data: { mantenimientoId, repuestoId, cantidad, costoUnitarioMomento: rep.rpv_costo_unitario, usuarioRegistroId: Number(usuarioId) },
    });
    await tx.repuesto.update({ where: { id: repuestoId }, data: { stockActual: { decrement: cantidad } } });
  });

  return obtener(mantenimientoId);
}

/** HU-20: cierra el mantenimiento y devuelve el vehículo a disponible o fuera de servicio. */
async function cerrar(id, entrada = {}) {
  const mantenimientoId = idEntero(id);
  const estadoVehiculo = texto(entrada.mtv_estado_vehiculo);
  if (!ESTADOS_AL_CERRAR.includes(estadoVehiculo)) {
    throw invalido('Estado de vehículo no permitido al cerrar el mantenimiento', 'estado_invalido');
  }
  const costoManoObra = texto(entrada.mtv_costo_mano_obra) === ''
    ? null
    : decimalNoNegativo(entrada.mtv_costo_mano_obra, 'El costo de mano de obra');

  await prisma.$transaction(async (tx) => {
    const [mant] = await sqlDeRegistro(tx, 'mantenimiento', { id: mantenimientoId }, () => tx.$queryRaw`SELECT mtv_id, mtv_vehiculo_id, mtv_estado FROM mantenimientos WHERE mtv_id = ${mantenimientoId} FOR UPDATE`);
    if (!mant) throw noEncontrado('mantenimiento_no_encontrado', 'El mantenimiento seleccionado ya no existe');
    if (mant.mtv_estado !== 'en_proceso') throw conflicto('mantenimiento_cerrado', 'Este mantenimiento ya fue finalizado');

    await sqlDeRegistro(tx, 'vehiculo', { id: mant.mtv_vehiculo_id }, () => tx.$queryRaw`SELECT veh_id FROM vehiculos WHERE veh_id = ${mant.mtv_vehiculo_id} FOR UPDATE`);

    await tx.mantenimiento.update({
      where: { id: mantenimientoId },
      data: { estado: 'finalizado', fechaSalida: new Date(), costoManoObra },
    });
    await tx.vehiculo.update({ where: { id: mant.mtv_vehiculo_id }, data: { estado: estadoVehiculo } });
  });

  return obtener(mantenimientoId);
}

/** Para el dashboard: abiertos y prolongados (HU-29). */
async function contarAbiertos() {
  const limite = new Date(Date.now() - DIAS_PROLONGADO * MS_DIA);
  const [enProceso, prolongados] = await Promise.all([
    prisma.mantenimiento.count({ where: { estado: 'en_proceso' } }),
    prisma.mantenimiento.count({ where: { estado: 'en_proceso', fechaIngreso: { lte: limite } } }),
  ]);
  return { enProceso, prolongados };
}

module.exports = {
  listar, obtener, vehiculosDisponibles, crear, registrarRepuesto, cerrar, contarAbiertos,
  mapMantenimiento, costoRepuestos, diasAbierto,
  TIPOS_MANTENIMIENTO, ESTADOS_AL_CERRAR, DIAS_PROLONGADO,
};
