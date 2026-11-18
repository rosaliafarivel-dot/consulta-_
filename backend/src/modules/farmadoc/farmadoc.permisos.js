const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const MODULOS = ['organizacion', 'catalogo_insumos', 'movimientos', 'reportes', 'notificaciones'];
const ACCIONES = ['ver', 'crear', 'editar', 'eliminar'];

const matrizVacia = (valor) =>
  Object.fromEntries(MODULOS.map((m) => [m, Object.fromEntries(ACCIONES.map((a) => [a, valor]))]));

/**
 * Permisos por acción de un rol. Integra sólo controla la visibilidad del módulo
 * (modulo_rol); el detalle ver/crear/editar/eliminar que tenía Farmadoc vive en
 * `farmadoc_permisos`. El rol `admin` de Integra tiene acceso total.
 */
async function permisosDeRol(rolId, rolCodigo) {
  if (rolCodigo === 'admin') return matrizVacia(true);
  const permisos = matrizVacia(false);
  const filas = await prisma.farmadocPermiso.findMany({ where: { rolId } });
  for (const f of filas) {
    if (!permisos[f.modulo]) continue;
    permisos[f.modulo] = { ver: f.ver, crear: f.crear, editar: f.editar, eliminar: f.eliminar };
  }
  return permisos;
}

/**
 * Middleware (después de authJwt): deja en `req.farmadoc` los permisos del rol y la
 * sucursal de la sede de sesión. `verTodos` permite gestionar borradores ajenos
 * dentro de esa sede; no evita el filtro obligatorio del cliente Prisma.
 */
async function cargarContexto(req, res, next) {
  try {
    const { rolId, rolCodigo } = req.usuario;
    const id = Number(req.usuario.id);
    const [permisos, perfil] = await Promise.all([
      permisosDeRol(rolId, rolCodigo),
      prisma.farmadocPerfil.findUnique({ where: { usuarioId: id } }),
    ]);
    const sedeOperacion = req.sedeOperacionId ?? req.usuario.establecimientoId;
    const sucursalSesion = sedeOperacion > 0
      ? await prisma.farmadocSucursal.findFirst({ where: { activo: true, sedeId: sedeOperacion } }) : null;
    req.farmadoc = {
      usuarioId: id,
      rolId,
      rolCodigo,
      permisos,
      sucursalId: sucursalSesion?.id ?? (req.usuario.establecimientoId ? null : perfil?.sucursalId ?? null),
      debeCambiarPassword: perfil?.debeCambiarPassword ?? false,
      verTodos: permisos.movimientos.eliminar,
    };
    next();
  } catch (err) {
    next(err);
  }
}

function requierePermiso(modulo, accion) {
  return function verificar(req, res, next) {
    if (!req.farmadoc?.permisos?.[modulo]?.[accion]) {
      return next(new ApiError(403, 'no_autorizado', 'Tu rol no tiene permiso para esta acción.'));
    }
    return next();
  };
}

module.exports = { MODULOS, ACCIONES, permisosDeRol, cargarContexto, requierePermiso };
