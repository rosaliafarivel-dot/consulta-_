const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { listarModulos, listarMenusDeModulo } = require('../modulos/modulos.service');
const { sedeDeSolicitud } = require('../../middleware/sede-afiliacion');
const asyncHandler = require('../../middleware/async-handler');

async function menusPermitidos(usuario) {
  if (!Number(usuario?.id) || usuario.rolCodigo === 'enfermeria_exclusiva') return [];
  const cuenta = await prisma.usuario.findUnique({
    where: { id: Number(usuario.id) },
    select: { estado: true, rolId: true },
  });
  if (cuenta?.estado !== 'activo' || cuenta.rolId !== usuario.rolId) return [];
  const modulos = await listarModulos({ rolId: usuario.rolId, usuarioId: usuario.id });
  const modulo = modulos.find(m => m.mdl_ruta === '/fichaje');
  if (!modulo) return [];
  const menus = await listarMenusDeModulo(modulo.mdl_id, usuario.rolId, usuario.rolCodigo);
  const consulta = modulos.find(m => m.mdl_ruta === '/consulta-externa');
  const clinicos = { '/fichaje/signos-vitales': '/consulta-externa/signos-vitales', '/fichaje/consultorios': '/consulta-externa/consulta' };
  if (!menus.some(m => clinicos[m.mns_ruta])) return menus;
  const permitidos = consulta ? await listarMenusDeModulo(consulta.mdl_id, usuario.rolId, usuario.rolCodigo) : [];
  const rutas = new Set(permitidos.map(m => m.mns_ruta));
  return menus.filter(m => !clinicos[m.mns_ruta] || rutas.has(clinicos[m.mns_ruta]) ||
    // Enfermería tiene permiso específico de Fichaje para tomar signos; no
    // debe depender del permiso de agenda/consulta externa para registrar.
    (usuario.rolCodigo === 'enfermeria' && m.mns_ruta === '/fichaje/signos-vitales'));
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
    if (!menus.some(menu => menu.mns_ruta === `/fichaje/${seccion}`)) {
      throw new ApiError(403, 'no_autorizado', 'No tiene permiso para esta operación de Fichaje.');
    }
    req.fichajeSedeId = exigirSede(req);
    next();
  });
}

module.exports = {
  menusPermitidos,
  exigirSede,
  permiso,
};
