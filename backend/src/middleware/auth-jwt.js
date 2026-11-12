const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/api-error');

function authJwt(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new ApiError(401, 'no_autenticado', 'Falta el token de autenticación'));
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    if (payload.rolCodigo === 'PORTAL_EMPLEADOR') return next(new ApiError(403, 'sesion_institucional_requerida', 'El acceso patronal no autoriza operaciones institucionales'));
    req.usuario = { id: payload.sub, rolId: payload.rolId, rolCodigo: payload.rolCodigo };
    return next();
  } catch (err) {
    return next(new ApiError(401, 'token_invalido', 'Token inválido o expirado'));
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
