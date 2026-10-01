const prisma = require('../../config/prisma-client');
const {
  TIPOS_VEHICULO, invalido, noEncontrado, conflicto,
  texto, textoOpcional, textoRequerido, entero, decimalNoNegativo, aISO,
} = require('../../utils/vehiculos');

const ESTADOS_REPUESTO = ['activo', 'inactivo'];
const num = (d) => (d === null || d === undefined ? null : Number(d));
const esCritico = (r) => r.estado === 'activo' && r.stockActual <= r.stockMinimo;

function normalizarRepuesto(entrada = {}, { parcial = false } = {}) {
  const d = {};
  const tiene = (campo) => entrada[campo] !== undefined;
  const requerido = (campo) => {
    if (!parcial && !tiene(campo)) throw invalido(`${campo} es requerido`);
    return tiene(campo);
  };
  if (requerido('rpv_codigo')) d.codigo = textoRequerido(entrada.rpv_codigo, 'El código');
  if (requerido('rpv_nombre')) d.nombre = textoRequerido(entrada.rpv_nombre, 'El nombre');
  if (tiene('rpv_categoria')) d.categoria = textoOpcional(entrada.rpv_categoria);
  if (tiene('rpv_tipo_vehiculo')) {
    const tipo = textoOpcional(entrada.rpv_tipo_vehiculo);
    if (tipo && !TIPOS_VEHICULO.includes(tipo)) throw invalido('Selecciona un tipo de vehículo válido');
    d.tipoVehiculo = tipo;
  }
  if (tiene('rpv_ubicacion')) d.ubicacion = textoOpcional(entrada.rpv_ubicacion);
  if (tiene('rpv_stock_actual')) d.stockActual = entero(entrada.rpv_stock_actual, 'El stock actual');
  else if (!parcial) d.stockActual = 0;
  if (tiene('rpv_stock_minimo')) d.stockMinimo = entero(entrada.rpv_stock_minimo, 'El stock mínimo');
  else if (!parcial) d.stockMinimo = 0;
  if (tiene('rpv_costo_unitario')) d.costoUnitario = decimalNoNegativo(entrada.rpv_costo_unitario, 'El costo unitario');
  else if (!parcial) d.costoUnitario = 0;
  if (tiene('rpv_estado')) {
    const estado = texto(entrada.rpv_estado);
    if (!ESTADOS_REPUESTO.includes(estado)) throw invalido('El estado debe ser activo o inactivo', 'estado_invalido');
    d.estado = estado;
  }
  return d;
}

function mapRepuesto(r) {
  return {
    rpv_id: r.id,
    rpv_codigo: r.codigo,
    rpv_nombre: r.nombre,
    rpv_categoria: r.categoria,
    rpv_tipo_vehiculo: r.tipoVehiculo,
    rpv_ubicacion: r.ubicacion,
    rpv_stock_actual: r.stockActual,
    rpv_stock_minimo: r.stockMinimo,
    rpv_costo_unitario: num(r.costoUnitario),
    rpv_estado: r.estado,
    rpv_stock_critico: esCritico(r),
    rpv_creado_en: aISO(r.creadoEn),
  };
}

async function existenteOFalla(id) {
  const r = await prisma.repuesto.findUnique({ where: { id: Number(id) } });
  if (!r) throw noEncontrado('repuesto_no_encontrado', 'El repuesto no existe');
  return r;
}

async function verificarCodigo(codigo, excluirId) {
  const otro = await prisma.repuesto.findFirst({ where: { codigo, ...(excluirId ? { NOT: { id: excluirId } } : {}) } });
  if (otro) throw conflicto('codigo_duplicado', `Ya existe un repuesto con el código ${codigo}`);
}

/**
 * `disponibles`: los que pueden usarse en un mantenimiento (activos y con stock).
 * `criticos`: activos con stock actual <= stock mínimo (Prisma no compara dos columnas, se filtra aquí).
 */
async function listar({ q, estado, tipo, criticos, disponibles } = {}) {
  const where = {};
  if (disponibles) { where.estado = 'activo'; where.stockActual = { gt: 0 }; }
  else if (estado) where.estado = String(estado);
  if (tipo) where.tipoVehiculo = String(tipo);
  const busqueda = texto(q);
  if (busqueda) {
    where.OR = ['codigo', 'nombre', 'categoria'].map((campo) => ({ [campo]: { contains: busqueda, mode: 'insensitive' } }));
  }
  let filas = await prisma.repuesto.findMany({ where, orderBy: { nombre: 'asc' } });
  if (criticos) filas = filas.filter(esCritico);
  return filas.map(mapRepuesto);
}

async function contarCriticos() {
  const activos = await prisma.repuesto.findMany({
    where: { estado: 'activo' },
    select: { estado: true, stockActual: true, stockMinimo: true },
  });
  return activos.filter(esCritico).length;
}

async function obtener(id) {
  return mapRepuesto(await existenteOFalla(id));
}

async function crear(entrada) {
  const d = normalizarRepuesto(entrada);
  await verificarCodigo(d.codigo);
  delete d.estado;
  try {
    return mapRepuesto(await prisma.repuesto.create({ data: { ...d, estado: 'activo' } }));
  } catch (err) {
    if (err.code === 'P2002') throw conflicto('codigo_duplicado', `Ya existe un repuesto con el código ${d.codigo}`);
    throw err;
  }
}

async function actualizar(id, entrada) {
  const actual = await existenteOFalla(id);
  const d = normalizarRepuesto(entrada, { parcial: true });
  if (d.codigo && d.codigo !== actual.codigo) await verificarCodigo(d.codigo, actual.id);
  try {
    return mapRepuesto(await prisma.repuesto.update({ where: { id: actual.id }, data: d }));
  } catch (err) {
    if (err.code === 'P2002') throw conflicto('codigo_duplicado', 'Ya existe un repuesto con ese código');
    throw err;
  }
}

module.exports = { listar, obtener, crear, actualizar, contarCriticos, normalizarRepuesto, mapRepuesto, esCritico };
