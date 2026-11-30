const { Router } = require('express');
const asyncHandler = require('../../middleware/async-handler');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const api = require('../../utils/api-token');
const router = Router();
const admin = [authJwt, requireRole('admin', 'asuss')];
const mapear = (t) => ({ id: t.id, consumidor: t.consumidor, tipo: t.tipo, empresa: t.empresa, prefijo: t.prefijo, scopes: t.scopes, estado: t.estado, expiraEn: t.expiraEn, ultimoUsoEn: t.ultimoUsoEn, notas: t.notas, creadoEn: t.creadoEn, revocadoEn: t.revocadoEn });

router.get('/catalogo', ...admin, (req, res) => res.json({ data: { scopes: Object.entries(api.SCOPES).map(([codigo, descripcion]) => ({ codigo, descripcion })), tipos: ['institucional', 'empresa'] } }));
router.get('/', ...admin, asyncHandler(async (req, res) => res.json({ data: (await prisma.apiToken.findMany({ include: { empresa: { select: { id: true, razonSocial: true, nit: true } } }, orderBy: { id: 'desc' } })).map(mapear) })));
router.post('/', ...admin, asyncHandler(async (req, res) => {
  const consumidor = String(req.body?.consumidor ?? '').trim(); const tipo = String(req.body?.tipo ?? 'institucional'); const scopes = api.normalizarScopes(req.body?.scopes);
  if (!consumidor || !['institucional', 'empresa'].includes(tipo) || !scopes.length) throw new ApiError(400, 'datos_invalidos', 'Consumidor, tipo y al menos un alcance son obligatorios');
  const empresaId = tipo === 'empresa' ? Number(req.body?.empresaId) : null;
  if (tipo === 'empresa' && (!Number.isInteger(empresaId) || !(await prisma.empresa.findUnique({ where: { id: empresaId } })))) throw new ApiError(400, 'empresa_invalida', 'El token de empresa requiere una empresa existente');
  const secreto = api.generar(); const creado = await prisma.apiToken.create({ data: { consumidor, tipo, empresaId, prefijo: secreto.prefijo, hash: secreto.hash, scopes, expiraEn: req.body?.expiraEn ? new Date(req.body.expiraEn) : null, notas: String(req.body?.notas ?? '').trim() || null, creadoPor: req.usuario.id }, include: { empresa: { select: { id: true, razonSocial: true, nit: true } } } });
  res.status(201).json({ data: { ...mapear(creado), token: secreto.textoPlano } });
}));
router.post('/:id/revocar', ...admin, asyncHandler(async (req, res) => { const r = await prisma.apiToken.updateMany({ where: { id: Number(req.params.id), estado: 'activo' }, data: { estado: 'revocado', revocadoPor: req.usuario.id, revocadoEn: new Date() } }); if (!r.count) throw new ApiError(409, 'token_no_activo', 'El token no existe o ya fue revocado'); res.json({ data: { revocado: true } }); }));
router.get('/accesos/lista', ...admin, asyncHandler(async (req, res) => res.json({ data: await prisma.accesoApi.findMany({ include: { token: { select: { consumidor: true, prefijo: true } } }, orderBy: { id: 'desc' }, take: 200 }) })));
module.exports = router;
