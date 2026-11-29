const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const bitacora = require('./bitacora.service');

const map = (p) => ({
  prv_id: p.id, prv_nombre: p.nombre, prv_direccion: p.direccion,
  prv_telefono: p.telefono, prv_correo: p.correo, prv_activo: p.activo,
});

function normalizar({ prv_nombre, prv_direccion, prv_telefono, prv_correo }) {
  const nombre = String(prv_nombre ?? '').trim();
  if (!nombre) throw new ApiError(400, 'datos_invalidos', 'prv_nombre es requerido');
  const correo = String(prv_correo ?? '').trim();
  if (correo && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) {
    throw new ApiError(400, 'datos_invalidos', 'prv_correo no es un correo válido');
  }
  return {
    nombre,
    direccion: String(prv_direccion ?? '').trim(),
    telefono: String(prv_telefono ?? '').trim(),
    correo,
  };
}

async function listar({ incluirInactivos = false } = {}) {
  const registros = await prisma.proveedor.findMany({
    where: incluirInactivos ? {} : { activo: true }, orderBy: { nombre: 'asc' },
  });
  return registros.map(map);
}

async function crear(body) {
  const datos = normalizar(body);
  if (await prisma.proveedor.findUnique({ where: { nombre: datos.nombre } })) {
    throw new ApiError(409, 'nombre_duplicado', 'Ya existe un proveedor con ese nombre');
  }
  const actor = bitacora.actor();
  const creado = await prisma.proveedor.create({ data: datos });
  await bitacora.registrar(prisma, {
    actor, accion: 'proveedor.crear', entidad: 'proveedor', entidadId: creado.id, documento: creado.nombre,
    resumen: `Proveedor «${creado.nombre}» creado`, datos: { ...datos },
  });
  return map(creado);
}

async function actualizar(id, body) {
  const existente = await prisma.proveedor.findUnique({ where: { id: Number(id) } });
  if (!existente) throw new ApiError(404, 'proveedor_no_encontrado', 'El proveedor no existe');
  const datos = normalizar({ prv_nombre: existente.nombre, prv_direccion: existente.direccion, prv_telefono: existente.telefono, prv_correo: existente.correo, ...body });
  if (datos.nombre !== existente.nombre && await prisma.proveedor.findUnique({ where: { nombre: datos.nombre } })) {
    throw new ApiError(409, 'nombre_duplicado', 'Ya existe un proveedor con ese nombre');
  }
  if (typeof body.prv_activo === 'boolean') datos.activo = body.prv_activo;
  const actor = bitacora.actor();
  const actualizado = await prisma.proveedor.update({ where: { id: existente.id }, data: datos });
  const cambios = {};
  for (const k of ['nombre', 'direccion', 'telefono', 'correo', 'activo']) {
    if (existente[k] !== actualizado[k]) cambios[k] = { antes: existente[k], despues: actualizado[k] };
  }
  const activacion = 'activo' in cambios ? (actualizado.activo ? 'activado' : 'desactivado') : null;
  await bitacora.registrar(prisma, {
    actor, accion: 'proveedor.actualizar', entidad: 'proveedor', entidadId: actualizado.id, documento: actualizado.nombre,
    resumen: `Proveedor «${actualizado.nombre}» ${activacion ?? 'actualizado'}${Object.keys(cambios).length ? ` (${Object.keys(cambios).join(', ')})` : ' (sin cambios)'}`,
    datos: { cambios },
  });
  return map(actualizado);
}

/** Busca por nombre exacto (sin distinguir mayúsculas) o lo crea: lo usan los ingresos, que traen el proveedor como texto. */
async function obtenerOCrearPorNombre(tx, nombre, { actor, usuario, documento } = {}) {
  const limpio = String(nombre ?? '').trim();
  if (!limpio) return null;
  const existente = await tx.proveedor.findFirst({ where: { nombre: { equals: limpio, mode: 'insensitive' } } });
  if (existente) return existente;
  const creado = await tx.proveedor.create({ data: { nombre: limpio } });
  await bitacora.registrar(tx, {
    actor, usuario, accion: 'proveedor.crear', entidad: 'proveedor', entidadId: creado.id, documento: creado.nombre,
    resumen: `Proveedor «${creado.nombre}» creado automáticamente${documento ? ` al confirmar ${documento}` : ''}`,
    datos: { automatico: true, documento: documento ?? '' },
  });
  return creado;
}

module.exports = { listar, crear, actualizar, obtenerOCrearPorNombre, map };
