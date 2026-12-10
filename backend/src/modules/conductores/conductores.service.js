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
const CAMPOS_CONDUCTOR = {
  id: true,
  nombreCompleto: true,
  ci: true,
  numeroLicencia: true,
  categoriaLicencia: true,
  fechaVencimientoLicencia: true,
  telefono: true,
  correo: true,
  estado: true,
  creadoEn: true,
  actualizadoEn: true,
};
const SELECT_CONDUCTOR_CON_CUENTA = {
  ...CAMPOS_CONDUCTOR,
  usuarioId: true,
  usuario: { select: { nombre: true, apellido: true, usuario: true } },
};

function esDesfaseEsquemaPrisma(err) {
  return err?.code === 'P2022' || /unknown (?:field|argument)/i.test(err?.message || '');
}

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
  if (tiene('cnd_usuario_id')) {
    const valor = entrada.cnd_usuario_id;
    d.usuarioId = valor === null || valor === '' ? null : Number(valor);
    if (d.usuarioId !== null && (!Number.isSafeInteger(d.usuarioId) || d.usuarioId < 1)) {
      throw invalido('Selecciona una cuenta de chofer válida');
    }
    if (typeof valor === 'boolean' || (typeof valor === 'object' && valor !== null)) {
      throw invalido('Selecciona una cuenta de chofer válida');
    }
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
    cnd_usuario_id: c.usuarioId ?? null,
    cnd_usuario_nombre: c.usuario ? `${c.usuario.nombre} ${c.usuario.apellido}`.trim() : null,
    cnd_usuario: c.usuario?.usuario ?? null,
    cnd_estado: c.estado,
    cnd_creado_en: aISO(c.creadoEn),
    cnd_actualizado_en: aISO(c.actualizadoEn),
  };
}

async function existenteOFalla(id) {
  const c = await prisma.conductor.findUnique({ where: { id: Number(id) }, select: CAMPOS_CONDUCTOR });
  if (!c) throw noEncontrado('conductor_no_encontrado', 'El conductor no existe');
  return c;
}

async function buscarConductorConCuenta(id) {
  const where = { id: Number(id) };
  try {
    return await prisma.conductor.findUnique({ where, select: SELECT_CONDUCTOR_CON_CUENTA });
  } catch (err) {
    if (!esDesfaseEsquemaPrisma(err)) throw err;
    return prisma.conductor.findUnique({ where, select: CAMPOS_CONDUCTOR });
  }
}

async function validarCuentaChofer(usuarioId, sedeId, excluirConductorId) {
  if (usuarioId === null || usuarioId === undefined) return;
  const cuenta = await prisma.usuario.findUnique({
    where: { id: usuarioId },
    select: { id: true, nombre: true, apellido: true, usuario: true, estado: true, establecimientoId: true, rol: { select: { codigo: true } } },
  });
  if (!cuenta || cuenta.estado !== 'activo' || cuenta.rol.codigo !== 'chofer') {
    throw invalido('La cuenta vinculada debe estar activa y tener el rol Chofer');
  }
  if (sedeId && cuenta.establecimientoId !== sedeId) {
    throw invalido('La cuenta de chofer debe pertenecer a la misma sede del conductor');
  }
  const yaVinculada = await prisma.conductor.findFirst({
    where: { usuarioId, ...(excluirConductorId ? { id: { not: excluirConductorId } } : {}) },
    select: { id: true },
  });
  if (yaVinculada) throw conflicto('cuenta_chofer_vinculada', 'Esta cuenta ya está vinculada a otro conductor');
}

async function listarCuentasChofer({ sedeId, conductorId } = {}) {
  const cuentas = await prisma.usuario.findMany({
    where: { estado: 'activo', rol: { codigo: 'chofer' }, ...(sedeId ? { establecimientoId: sedeId } : {}) },
    select: { id: true, nombre: true, apellido: true, usuario: true, establecimientoId: true },
    orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }],
  });
  const vinculaciones = await prisma.conductor.findMany({
    where: { usuarioId: { in: cuentas.map((c) => c.id) }, ...(conductorId ? { id: { not: conductorId } } : {}) },
    select: { usuarioId: true },
  });
  const ocupadas = new Set(vinculaciones.map((c) => c.usuarioId));
  return cuentas.filter((c) => !ocupadas.has(c.id)).map((c) => ({
    srs_id: c.id,
    srs_nombre: c.nombre,
    srs_apellido: c.apellido,
    srs_usuario: c.usuario,
    srs_establecimiento_id: c.establecimientoId,
  }));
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
  let filas;
  try {
    filas = await prisma.conductor.findMany({ where, orderBy: { nombreCompleto: 'asc' }, select: SELECT_CONDUCTOR_CON_CUENTA });
  } catch (err) {
    // Mantiene operativas las listas durante el despliegue escalonado del
    // vínculo conductor-usuario o si el cliente Prisma quedó desfasado.
    if (!esDesfaseEsquemaPrisma(err)) throw err;
    filas = await prisma.conductor.findMany({ where, orderBy: { nombreCompleto: 'asc' }, select: CAMPOS_CONDUCTOR });
  }
  return filas.map(mapConductor);
}

async function obtener(id) {
  const c = await buscarConductorConCuenta(id);
  if (!c) throw noEncontrado('conductor_no_encontrado', 'El conductor no existe');
  return mapConductor(c);
}

async function crear(entrada, { sedeId } = {}) {
  const d = normalizarConductor(entrada);
  await verificarUnicos(d);
  await validarCuentaChofer(d.usuarioId, sedeId);
  try {
    const select = d.usuarioId === undefined ? CAMPOS_CONDUCTOR : SELECT_CONDUCTOR_CON_CUENTA;
    return mapConductor(await prisma.conductor.create({ data: { ...d, estado: 'activo' }, select }));
  } catch (err) {
    if (err.code === 'P2002') throw conflicto('duplicado', 'Ya existe un conductor con esa cédula o licencia');
    throw err;
  }
}

async function actualizar(id, entrada, { sedeId } = {}) {
  const actual = await existenteOFalla(id);
  const d = normalizarConductor(entrada, { parcial: true });
  await verificarUnicos(
    { ci: d.ci && d.ci !== actual.ci ? d.ci : null, numeroLicencia: d.numeroLicencia && d.numeroLicencia !== actual.numeroLicencia ? d.numeroLicencia : null },
    actual.id,
  );
  if (d.usuarioId !== undefined && d.usuarioId !== actual.usuarioId) {
    await validarCuentaChofer(d.usuarioId, sedeId, actual.id);
  }
  try {
    const select = d.usuarioId === undefined ? CAMPOS_CONDUCTOR : SELECT_CONDUCTOR_CON_CUENTA;
    return mapConductor(await prisma.conductor.update({ where: { id: actual.id }, data: d, select }));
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
  return mapConductor(await prisma.conductor.update({ where: { id: actual.id }, data: { estado: nuevo }, select: CAMPOS_CONDUCTOR }));
}

module.exports = { listar, listarCuentasChofer, obtener, crear, actualizar, cambiarEstado, normalizarConductor, mapConductor };
