const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/api-error');
const principalLocal = require('../config/servidor-principal-local');

async function authJwt(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new ApiError(401, 'no_autenticado', 'Falta el token de autenticación'));
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (payload.rolCodigo === 'PORTAL_EMPLEADOR' || payload.alcance === 'portal_empleador') {
      return next(new ApiError(403, 'acceso_denegado_portal', 'El token del Portal del Empleador no tiene acceso a rutas internas de INTEGRA'));
    }
    req.usuario = {
      id: payload.sub, rolId: payload.rolId, rolCodigo: payload.rolCodigo,
      establecimientoId: payload.establecimientoId,
      ...(payload.alcanceDatos ? { alcanceDatos: payload.alcanceDatos } : {}),
    };
    if ((payload.alcanceDatos === 'global_local' || payload.establecimientoId === principalLocal.ID_PRINCIPAL_LOCAL) &&
      !principalLocal.esSesionPrincipal(req)) {
      return next(new ApiError(401, 'principal_local_no_disponible', 'Esta sesión de Servidor principal no está habilitada en este entorno'));
    }
  } catch (err) {
    return next(new ApiError(401, 'token_invalido', 'Token inválido o expirado'));
  }
  try {
    const valor = req.headers['x-integra-sede-operacion'];
    const modifica = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    const rutaBase = (req.originalUrl || req.url || '').split('?')[0];
    const esCotizacionesNacional = /^\/api\/(?:portal-empleador|cotizaciones|empresas\/\d+\/cotizaciones)(?:\/|$)/.test(rutaBase);
    if (principalLocal.esSesionPrincipal(req) && (modifica || valor !== undefined) &&
      !(esCotizacionesNacional && valor === undefined) &&
      rutaBase !== '/api/auth/logout') {
      const sedeId = typeof valor === 'string' && /^[1-9][0-9]*$/.test(valor) ? Number(valor) : NaN;
      if (!Number.isSafeInteger(sedeId)) {
        return next(new ApiError(400, 'principal_seleccione_sede', 'Seleccione la sucursal de operación en la barra de Servidor principal antes de guardar.'));
      }
      const prisma = require('../config/prisma-client');
      const sede = await prisma.establecimiento.findUnique({ where: { id: sedeId } });
      if (!sede || sede.estado !== 'activo') {
        return next(new ApiError(400, 'sede_operacion_invalida', 'La sucursal de operación no existe o está inactiva.'));
      }
      req.sedeOperacionId = sedeId;
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

function requireRole(...rolesPermitidos) {
  return function checkRole(req, res, next) {
    if (!req.usuario) {
      return next(new ApiError(401, 'no_autenticado', 'Falta el token de autenticación'));
    }
    if (rolesPermitidos.length > 0 && !rolesPermitidos.includes(req.usuario.rolCodigo)) {
      return next(new ApiError(403, 'no_autorizado', 'No tiene permiso para esta acción'));
    }
    return next();
  };
}

module.exports = { authJwt, requireRole };
