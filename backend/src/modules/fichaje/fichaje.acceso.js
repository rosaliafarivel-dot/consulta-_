const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { listarModulos, listarMenusDeModulo } = require('../modulos/modulos.service');
const { sedeDeSolicitud } = require('../../middleware/sede-afiliacion');
const asyncHandler = require('../../middleware/async-handler');

const MODULO_ID_DEFECTO = 41;
const RAIZ = '/fichaje';

async function obtenerModuloIdFichaje() {
  if (typeof prisma.modulo?.findFirst !== 'function') return MODULO_ID_DEFECTO;
  const modulo = await prisma.modulo.findFirst({ where: { ruta: RAIZ }, select: { id: true } });
  return modulo?.id ?? MODULO_ID_DEFECTO;
}

async function menusPermitidos(usuario) {
  if (!Number(usuario?.id) || usuario.rolCodigo === 'enfermeria_exclusiva') return [];
  const cuenta = await prisma.usuario.findUnique({
    where: { id: Number(usuario.id) },
    select: { estado: true, rolId: true },
  });
  if (cuenta?.estado !== 'activo' || cuenta.rolId !== usuario.rolId) return [];

  const moduloId = await obtenerModuloIdFichaje();
  const modulosVisibles = await listarModulos({ rolId: usuario.rolId, usuarioId: usuario.id });
  if (!modulosVisibles.some((m) => m.mdl_id === moduloId)) return [];

  return listarMenusDeModulo(moduloId, usuario.rolId);
}

function exigirSede(req) {
  if (req.usuario.alcanceDatos === 'global_local' && !req.sedeOperacionId) {
    throw new ApiError(400, 'principal_seleccione_sede', 'Seleccione una sucursal para operar en Fichaje.');
  }
  return sedeDeSolicitud(req);
}

function permiso(seccion) {
  return asyncHandler(async (req, res, next) => {
    const menus = await menusPermitidos(req.usuario);
    if (!menus.some((menu) => menu.mns_ruta === `${RAIZ}/${seccion}`)) {
      throw new ApiError(403, 'no_autorizado', 'No tiene permiso para esta operación de Fichaje.');
    }
    req.fichajeSedeId = exigirSede(req);
    next();
  });
}

module.exports = {
  MODULO_ID_DEFECTO,
  obtenerModuloIdFichaje,
  menusPermitidos,
  exigirSede,
  permiso,
};
