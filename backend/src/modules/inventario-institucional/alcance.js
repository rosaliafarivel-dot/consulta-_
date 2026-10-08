const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const u = require('../../utils/inventario-institucional');

/**
 * Alcance por almacén: qué almacenes ve y opera cada usuario (tabla iin_usuario_almacenes).
 *  - admin → todos (null).
 *  - usuario con asignaciones → solo esos almacenes.
 *  - usuario SIN asignaciones → todos (transición para no bloquear a nadie al instalar); con
 *    IIN_ALMACEN_ESTRICTO=1 en el .env pasa a no ver ninguno hasta que el admin lo asigne.
 * `alcance` es null (sin restricción) o { ids, nombres }.
 */
async function alcanceDe(usuario) {
  if (usuario.rolCodigo === u.ROL_ADMIN) return null;
  const filas = await prisma.iinUsuarioAlmacen.findMany({
    where: { usuarioId: usuario.id }, include: { almacen: { select: { id: true, nombre: true, activo: true } } },
  });
  const activas = filas.filter((f) => f.almacen.activo);
  if (!activas.length) return process.env.IIN_ALMACEN_ESTRICTO === '1' ? { ids: [], nombres: [] } : null;
  return { ids: activas.map((f) => f.almacen.id), nombres: activas.map((f) => f.almacen.nombre) };
}

const permite = (alcance, almacenId) => !alcance || alcance.ids.includes(almacenId);
const permiteNombre = (alcance, nombre) => !alcance || alcance.nombres.includes(nombre);

function exigir(alcance, almacenId) {
  if (!permite(alcance, almacenId)) throw new ApiError(403, 'almacen_no_autorizado', 'No tiene acceso a este almacén.');
}
function exigirNombre(alcance, nombre) {
  if (!permiteNombre(alcance, nombre)) throw new ApiError(403, 'almacen_no_autorizado', 'No tiene acceso a este almacén.');
}

/** Fragmento `where` para un campo de almacén: el almacén pedido (si se tiene acceso) o todos los permitidos. */
function filtroId(alcance, solicitado, campo = 'almacenId') {
  if (solicitado) { exigir(alcance, solicitado); return { [campo]: solicitado }; }
  return alcance ? { [campo]: { in: alcance.ids } } : {};
}
function filtroNombre(alcance, solicitadoNombre, campo = 'almacen') {
  if (solicitadoNombre) { exigirNombre(alcance, solicitadoNombre); return { [campo]: solicitadoNombre }; }
  return alcance ? { [campo]: { in: alcance.nombres } } : {};
}

module.exports = { alcanceDe, permite, exigir, exigirNombre, filtroId, filtroNombre };
