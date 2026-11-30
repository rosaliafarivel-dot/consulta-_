const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ROL_ADMIN = 'admin';

/**
 * Alcance por zona de los activos fijos (tabla usuarios_zonas):
 *  - admin → sin una restricción adicional por usuario (null).
 *  - usuario con zonas asignadas → sólo esas zonas; ve únicamente los activos de ellas.
 *  - usuario SIN zonas asignadas → todas (para no dejar sin acceso a nadie al instalar esta
 *    función); con ACTIVOS_ZONA_ESTRICTA=1 en el .env pasa a no ver ninguna hasta que se le asignen.
 * Devuelve null o { zonaIds }. El filtro obligatorio de sede del cliente Prisma
 * se aplica siempre, también al administrador; null nunca habilita otras sedes.
 */
async function alcanceDe(usuario) {
  if (!usuario || usuario.rolCodigo === ROL_ADMIN) return null;
  const filas = await prisma.usuarioZona.findMany({ where: { usuarioId: Number(usuario.id) }, select: { zonaId: true } });
  if (!filas.length) return process.env.ACTIVOS_ZONA_ESTRICTA === '1' ? { zonaIds: [] } : null;
  return { zonaIds: filas.map((f) => f.zonaId) };
}

/** Un activo sin zona no pertenece a ninguna zona asignable: sólo lo ve quien no tiene restricción. */
const permite = (alcance, zonaId) => !alcance || (zonaId != null && alcance.zonaIds.includes(Number(zonaId)));

function exigir(alcance, zonaId) {
  if (!permite(alcance, zonaId)) {
    throw new ApiError(403, 'zona_no_autorizada', 'No tiene acceso a la zona de este activo');
  }
}

module.exports = { alcanceDe, permite, exigir };
