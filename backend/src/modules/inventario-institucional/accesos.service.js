const prisma = require('../../config/prisma-client');
const u = require('../../utils/inventario-institucional');
const { entero, invalido, noEncontrado } = require('./inventario-institucional.service');

/**
 * Asignación de almacenes a usuarios del módulo (solo admin). Los usuarios son los de INTEGRA con alguno de los
 * roles del inventario; sin asignaciones ven todos los almacenes (o ninguno con IIN_ALMACEN_ESTRICTO=1).
 */
const ROLES_MODULO = [u.ROL_ENCARGADO, u.ROL_AUXILIAR, u.ROL_CONSULTA];

async function listar() {
  const [usuarios, almacenes, accesos] = await Promise.all([
    prisma.usuario.findMany({
      where: { estado: 'activo', rol: { codigo: { in: ROLES_MODULO } } },
      select: { id: true, nombre: true, apellido: true, usuario: true, rol: { select: { codigo: true, nombre: true } } },
      orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }],
    }),
    prisma.iinAlmacen.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
    prisma.iinUsuarioAlmacen.findMany(),
  ]);
  const porUsuario = new Map();
  for (const a of accesos) { if (!porUsuario.has(a.usuarioId)) porUsuario.set(a.usuarioId, []); porUsuario.get(a.usuarioId).push(a.almacenId); }
  return {
    estricto: process.env.IIN_ALMACEN_ESTRICTO === '1',
    almacenes: almacenes.map((a) => ({ id: a.id, nombre: a.nombre })),
    usuarios: usuarios.map((x) => ({ id: x.id, nombre: `${x.nombre} ${x.apellido}`.trim(), usuario: x.usuario, rol: x.rol.nombre, almacen_ids: porUsuario.get(x.id) ?? [] })),
  };
}

async function guardar(usuarioId, body) {
  const id = entero(usuarioId, 'usuario');
  const ids = [...new Set((Array.isArray(body.almacen_ids) ? body.almacen_ids : []).map((v) => entero(v, 'almacén')))];
  const usuario = await prisma.usuario.findFirst({ where: { id, estado: 'activo', rol: { codigo: { in: ROLES_MODULO } } }, select: { id: true } });
  if (!usuario) throw noEncontrado('Usuario no encontrado o sin rol del inventario');
  if (ids.length) {
    const validos = await prisma.iinAlmacen.count({ where: { id: { in: ids }, activo: true } });
    if (validos !== ids.length) throw invalido('Hay almacenes inexistentes o inactivos');
  }
  await prisma.$transaction([
    prisma.iinUsuarioAlmacen.deleteMany({ where: { usuarioId: id } }),
    ...(ids.length ? [prisma.iinUsuarioAlmacen.createMany({ data: ids.map((almacenId) => ({ usuarioId: id, almacenId })) })] : []),
  ]);
  return { usuario_id: id, almacen_ids: ids };
}

module.exports = { listar, guardar };
