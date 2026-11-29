const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/prisma-client');
const ApiError = require('../utils/api-error');
const asyncHandler = require('./async-handler');

const ROL_ENFERMERIA_EXCLUSIVA = 'enfermeria_exclusiva';

const restringirEnfermeriaExclusiva = asyncHandler(async (req, res, next) => {
  const [esquema, token] = (req.headers.authorization || '').split(' ');
  if (esquema !== 'Bearer' || !token) return next();

  let sesion;
  try {
    sesion = jwt.verify(token, env.jwtSecret);
  } catch {
    return next();
  }
  if (sesion.rolCodigo !== ROL_ENFERMERIA_EXCLUSIVA) return next();

  const { path, method } = req;
  const lectura = method === 'GET' || method === 'HEAD';
  if (path === '/api/enfermeria' || path.startsWith('/api/enfermeria/')) return next();
  if ((lectura && path === '/api/auth/me') || (method === 'POST' && ['/api/auth/login', '/api/auth/logout'].includes(path))) return next();
  if (path === '/api/usuarios/yo' || path.startsWith('/api/usuarios/yo/')) return next();
  if (lectura && (path === '/api/modulos' || path === '/api/establecimientos' || path === `/api/usuarios/${sesion.sub}/foto`)) return next();

  const menu = lectura && /^\/api\/modulos\/(\d+)\/menus$/.exec(path);
  if (menu) {
    const modulo = await prisma.modulo.findFirst({
      where: { id: Number(menu[1]), ruta: '/enfermeria', activo: true }, select: { id: true },
    });
    if (modulo) return next();
  }
  throw new ApiError(403, 'no_autorizado', 'Esta cuenta tiene acceso exclusivo a Enfermería');
});

module.exports = { restringirEnfermeriaExclusiva, ROL_ENFERMERIA_EXCLUSIVA };
