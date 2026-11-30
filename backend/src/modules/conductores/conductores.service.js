const prisma = require('../../config/prisma-client');
const {
  CATEGORIAS_LICENCIA,
  invalido,
  noEncontrado,
  conflicto,
  texto,
  textoOpcional,
  textoRequerido,
  fechaDia,
  aISODia,
  aISO,
  hoyISO,
} = require('../../utils/vehiculos');

const ESTADOS_CONDUCTOR = ['activo', 'inactivo'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizarConductor(entrada = {}, { parcial = false } = {}) {
  const d = {};
  const tiene = (campo) => entrada[campo] !== undefined;
  const requerido = (campo) => {
    if (!parcial && !tiene(campo)) throw invalido(`${campo} es requerido`);
    return tiene(campo);
  };

  if (requerido('cnd_nombre_completo')) d.nombreCompleto = textoRequerido(entrada.cnd_nombre_completo, 'El nombre completo');
  if (requerido('cnd_ci')) d.ci = textoRequerido(entrada.cnd_ci, 'La cédula de identidad');
  if (requerido('cnd_numero_licencia')) d.numeroLicencia = textoRequerido(entrada.cnd_numero_licencia, 'El número de licencia').toUpperCase();
  if (requerido('cnd_categoria_licencia')) {
    const cat = texto(entrada.cnd_categoria_licencia).toUpperCase();
    if (!CATEGORIAS_LICENCIA.includes(cat)) throw invalido('Selecciona una categoría de licencia válida (A, B, C o M)');
    d.categoriaLicencia = cat;
  }
  if (requerido('cnd_fecha_vencimiento_licencia')) {
    d.fechaVencimientoLicencia = fechaDia(entrada.cnd_fecha_vencimiento_licencia, 'La fecha de vencimiento de la licencia');
  }
  if (tiene('cnd_telefono')) d.telefono = textoOpcional(entrada.cnd_telefono);
  if (tiene('cnd_correo')) {
    const correo = textoOpcional(entrada.cnd_correo);
    if (correo && !EMAIL.test(correo)) throw invalido('El correo electrónico no es válido');
    d.correo = correo;
  }
  return d;
}

function mapConductor(c) {
  const vencimiento = aISODia(c.fechaVencimientoLicencia);
  return {
    cnd_id: c.id,
    cnd_nombre_completo: c.nombreCompleto,
    cnd_ci: c.ci,
    cnd_numero_licencia: c.numeroLicencia,
    cnd_categoria_licencia: c.categoriaLicencia,
    cnd_fecha_vencimiento_licencia: vencimiento,
    cnd_licencia_vencida: vencimiento < hoyISO(),
    cnd_telefono: c.telefono,
    cnd_correo: c.correo,
    cnd_estado: c.estado,
    cnd_creado_en: aISO(c.creadoEn),
    cnd_actualizado_en: aISO(c.actualizadoEn),
  };
}

async function existenteOFalla(id) {
  const c = await prisma.conductor.findUnique({ where: { id: Number(id) } });
  if (!c) throw noEncontrado('conductor_no_encontrado', 'El conductor no existe');
  return c;
}

async function verificarUnicos({ ci, numeroLicencia }, excluirId) {
  const filtroExcluir = excluirId ? { NOT: { id: excluirId } } : {};
  if (ci) {
    const otro = await prisma.conductor.findFirst({ where: { ci, ...filtroExcluir } });
    if (otro) throw conflicto('ci_duplicada', `Ya existe un conductor con la cédula ${ci}`);
  }
  if (numeroLicencia) {
    const otro = await prisma.conductor.findFirst({ where: { numeroLicencia, ...filtroExcluir } });
    if (otro) throw conflicto('licencia_duplicada', `Ya existe un conductor con la licencia ${numeroLicencia}`);
  }
}

/**
 * `disponibles`: conductores que HU-10 permite asignar — activos, con licencia
 * vigente y sin ninguna asignación activa.
 */
async function listar({ estado, q, disponibles } = {}) {
  const where = {};
  if (disponibles) {
    where.estado = 'activo';
    where.fechaVencimientoLicencia = { gte: fechaDia(hoyISO(), 'hoy') };
    where.asignaciones = { none: { estado: 'activa' } };
  } else if (estado) {
    where.estado = String(estado);
  }
  const busqueda = texto(q);
  if (busqueda) {
    where.OR = ['nombreCompleto', 'ci', 'numeroLicencia'].map((campo) => ({ [campo]: { contains: busqueda, mode: 'insensitive' } }));
  }
  const filas = await prisma.conductor.findMany({ where, orderBy: { nombreCompleto: 'asc' } });
  return filas.map(mapConductor);
}

async function obtener(id) {
  return mapConductor(await existenteOFalla(id));
}

async function crear(entrada) {
  const d = normalizarConductor(entrada);
  await verificarUnicos(d);
  try {
    return mapConductor(await prisma.conductor.create({ data: { ...d, estado: 'activo' } }));
  } catch (err) {
    if (err.code === 'P2002') throw conflicto('duplicado', 'Ya existe un conductor con esa cédula o licencia');
    throw err;
  }
}

async function actualizar(id, entrada) {
  const actual = await existenteOFalla(id);
  const d = normalizarConductor(entrada, { parcial: true });
  await verificarUnicos(
    { ci: d.ci && d.ci !== actual.ci ? d.ci : null, numeroLicencia: d.numeroLicencia && d.numeroLicencia !== actual.numeroLicencia ? d.numeroLicencia : null },
    actual.id,
  );
  try {
    return mapConductor(await prisma.conductor.update({ where: { id: actual.id }, data: d }));
  } catch (err) {
    if (err.code === 'P2002') throw conflicto('duplicado', 'Ya existe un conductor con esa cédula o licencia');
    throw err;
  }
}

/** No se puede desactivar a un conductor con una asignación activa. */
async function cambiarEstado(id, estado) {
  const nuevo = texto(estado);
  if (!ESTADOS_CONDUCTOR.includes(nuevo)) throw invalido('El estado debe ser activo o inactivo', 'estado_invalido');
  const actual = await existenteOFalla(id);
  if (nuevo === 'inactivo') {
    const activa = await prisma.asignacionVehiculo.count({ where: { conductorId: actual.id, estado: 'activa' } });
    if (activa > 0) {
      throw conflicto('conductor_con_asignacion', 'No puedes desactivar a un conductor mientras tenga una asignación activa');
    }
  }
  return mapConductor(await prisma.conductor.update({ where: { id: actual.id }, data: { estado: nuevo } }));
}

module.exports = { listar, obtener, crear, actualizar, cambiarEstado, normalizarConductor, mapConductor };
