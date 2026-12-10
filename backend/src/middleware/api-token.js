const crypto = require('crypto');
const prisma = require('../config/prisma-client');
const ApiError = require('../utils/api-error');

function registrar(req, res, tokenId, scope) {
  const inicio = Date.now();
  res.on('finish', () => prisma.accesoApi.create({ data: { tokenId, metodo: req.method, ruta: req.originalUrl.split('?')[0], scope: scope || req.apiScope || null, status: res.statusCode, duracionMs: Date.now() - inicio, ip: req.ip || req.socket?.remoteAddress || 'desconocida', userAgent: req.get('user-agent') || null } }).catch(() => {}));
}
async function autenticarApiToken(req, res, next) {
  try {
    const [scheme, texto] = String(req.headers.authorization || '').split(' ');
    if (scheme !== 'Bearer' || !texto?.startsWith('int_')) throw new ApiError(401, 'token_api_invalido', 'Se requiere un token de interoperabilidad');
    const prefijo = texto.slice(0, 20); const hash = crypto.createHash('sha256').update(texto).digest('hex');
    let token;
    req.autenticandoApiToken = true;
    try {
      token = await prisma.apiToken.findUnique({ where: { prefijo }, include: { empresa: { select: { id: true, razonSocial: true, nit: true } } } });
    } finally { delete req.autenticandoApiToken; }
    if (!token || token.hash !== hash || token.estado !== 'activo' || (token.expiraEn && token.expiraEn <= new Date())) throw new ApiError(401, 'token_api_invalido', 'El token no es válido, está vencido o fue revocado');
    req.apiToken = token;
    prisma.apiToken.update({ where: { id: token.id }, data: { ultimoUsoEn: new Date() } }).catch(() => {});
    registrar(req, res, token.id, null);
    next();
  } catch (error) { next(error); }
}
function requireScope(scope) { return (req, res, next) => { req.apiScope = scope; if (!req.apiToken?.scopes.includes(scope)) return next(new ApiError(403, 'scope_insuficiente', `El token no tiene el permiso ${scope}`)); next(); }; }
module.exports = { autenticarApiToken, requireScope };
