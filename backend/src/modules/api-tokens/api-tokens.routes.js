const { Router } = require('express');
const asyncHandler = require('../../middleware/async-handler');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const api = require('../../utils/api-token');
const { catalogo: catalogoEndpoints } = require('./endpoints');
const router = Router();
const admin = [authJwt, requireRole('admin', 'asuss')];
const scopesExpuestos = ['empresas:lectura', 'afiliacion:lectura', 'catalogos:lectura', 'agenda:lectura', 'reservas:lectura', 'reservas:escritura'];
const scopesInstitucionales = ['agenda:lectura', 'reservas:lectura', 'reservas:escritura'];
const includeEmpresa = { empresa: { select: { id: true, razonSocial: true, nit: true } } };
const mapear = (t) => ({ id: t.id, empresaId: t.empresaId, consumidor: t.consumidor, tipo: t.tipo, empresa: t.empresa, prefijo: t.prefijo, scopes: t.scopes, estado: t.estado, expiraEn: t.expiraEn, ultimoUsoEn: t.ultimoUsoEn, notas: t.notas, creadoEn: t.creadoEn, revocadoEn: t.revocadoEn });

router.get('/catalogo', ...admin, (req, res) => res.json({ data: {
  scopes: Object.entries(api.SCOPES)
    .filter(([codigo]) => scopesExpuestos.includes(codigo))
    .map(([codigo, descripcion]) => ({ codigo, descripcion })),
  tipos: ['institucional', 'empresa'],
  perfiles: [
    { codigo: 'asuss_consulta', nombre: 'ASUSS · consulta institucional', tipo: 'institucional', scopes: ['empresas:lectura', 'afiliacion:lectura', 'catalogos:lectura'] },
    { codigo: 'empresa_consulta', nombre: 'Empresa · consulta propia', tipo: 'empresa', scopes: ['empresas:lectura', 'afiliacion:lectura'] },
    { codigo: 'catalogos', nombre: 'Consulta de establecimientos', tipo: 'institucional', scopes: ['catalogos:lectura'] },
    { codigo: 'reserva_fichas', nombre: 'ASUSS · Reserva de Fichas', tipo: 'institucional', scopes: ['agenda:lectura', 'reservas:lectura', 'reservas:escritura'] },
  ],
} }));
router.get('/endpoints', ...admin, (req, res) => res.json({ data: catalogoEndpoints() }));
router.get('/', ...admin, asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.estado !== undefined) {
    if (!['activo', 'revocado'].includes(String(req.query.estado))) throw new ApiError(400, 'estado_invalido', 'El estado debe ser activo o revocado');
    where.estado = String(req.query.estado);
  }
  const tokens = await prisma.apiToken.findMany({ where, include: includeEmpresa, orderBy: { id: 'desc' } });
  res.json({ data: tokens.map(mapear) });
}));
router.post('/', ...admin, asyncHandler(async (req, res) => {
  const consumidor = String(req.body?.consumidor ?? '').trim(); const tipo = String(req.body?.tipo ?? 'institucional');
  const scopes = api.normalizarScopes(req.body?.scopes).filter(scope =>
    scopesExpuestos.includes(scope) && (tipo !== 'empresa' || !scopesInstitucionales.includes(scope))
  );
  if (!consumidor || !['institucional', 'empresa'].includes(tipo) || !scopes.length) throw new ApiError(400, 'datos_invalidos', 'Consumidor, tipo y al menos un alcance son obligatorios');
  const empresaId = tipo === 'empresa' ? Number(req.body?.empresaId) : null;
  if (tipo === 'empresa' && (!Number.isInteger(empresaId) || !(await prisma.empresa.findUnique({ where: { id: empresaId } })))) throw new ApiError(400, 'empresa_invalida', 'El token de empresa requiere una empresa existente');
  const fechaExpiracion = req.body?.expiraEn ? new Date(req.body.expiraEn) : null;
  if (fechaExpiracion && Number.isNaN(fechaExpiracion.getTime())) throw new ApiError(400, 'fecha_invalida', 'La fecha de expiración no es válida');
  const secreto = api.generar(); const creado = await prisma.apiToken.create({ data: { consumidor, tipo, empresaId, prefijo: secreto.prefijo, hash: secreto.hash, scopes, expiraEn: fechaExpiracion, notas: String(req.body?.notas ?? '').trim() || null, creadoPor: req.usuario.id }, include: includeEmpresa });
  res.status(201).json({ data: { ...mapear(creado), token: secreto.textoPlano } });
}));
router.post('/:id/revocar', ...admin, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, 'token_invalido', 'Identificador de token inválido');
  const actualizado = await prisma.apiToken.updateMany({ where: { id, estado: 'activo' }, data: { estado: 'revocado', revocadoPor: req.usuario.id, revocadoEn: new Date() } });
  if (!actualizado.count) throw new ApiError(409, 'token_no_activo', 'El token no existe o ya fue revocado');
  const token = await prisma.apiToken.findUnique({ where: { id }, include: includeEmpresa });
  res.json({ data: mapear(token) });
}));
router.post('/:id/rotar', ...admin, asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw new ApiError(400, 'token_invalido', 'Identificador de token inválido');
  const secreto = api.generar();
  const nuevo = await prisma.$transaction(async (tx) => {
    const anterior = await tx.apiToken.findUnique({ where: { id } });
    if (!anterior || anterior.estado !== 'activo') throw new ApiError(409, 'token_no_activo', 'El token no existe o ya fue revocado');
    await tx.apiToken.update({ where: { id }, data: { estado: 'revocado', revocadoPor: req.usuario.id, revocadoEn: new Date() } });
    return tx.apiToken.create({ data: {
      consumidor: anterior.consumidor,
      tipo: anterior.tipo,
      empresaId: anterior.empresaId,
      prefijo: secreto.prefijo,
      hash: secreto.hash,
      scopes: anterior.scopes,
      expiraEn: anterior.expiraEn,
      notas: anterior.notas,
      creadoPor: req.usuario.id,
      sedeId: anterior.sedeId,
    }, include: includeEmpresa });
  });
  res.status(201).json({ data: { ...mapear(nuevo), token: secreto.textoPlano } });
}));
async function listarAccesos(req, res) {
  const where = {};
  if (req.query.tokenId !== undefined) {
    const tokenId = Number(req.query.tokenId);
    if (!Number.isInteger(tokenId) || tokenId < 1) throw new ApiError(400, 'token_invalido', 'Identificador de token inválido');
    where.tokenId = tokenId;
  }
  if (req.query.status !== undefined) {
    const status = Number(req.query.status);
    if (!Number.isInteger(status) || status < 100 || status > 599) throw new ApiError(400, 'status_invalido', 'El código HTTP debe estar entre 100 y 599');
    where.status = status;
  }
  if (req.query.desde || req.query.hasta) {
    where.fecha = {};
    if (req.query.desde) {
      const desde = new Date(`${req.query.desde}T00:00:00.000Z`);
      if (Number.isNaN(desde.getTime())) throw new ApiError(400, 'fecha_invalida', 'La fecha inicial no es válida');
      where.fecha.gte = desde;
    }
    if (req.query.hasta) {
      const hasta = new Date(`${req.query.hasta}T23:59:59.999Z`);
      if (Number.isNaN(hasta.getTime())) throw new ApiError(400, 'fecha_invalida', 'La fecha final no es válida');
      where.fecha.lte = hasta;
    }
  }
  const registros = await prisma.accesoApi.findMany({ where, include: { token: { select: { consumidor: true, prefijo: true } } }, orderBy: { id: 'desc' }, take: 200 });
  res.json({ data: registros.map(a => ({ id: a.id, tokenId: a.tokenId, consumidor: a.token?.consumidor ?? null, prefijo: a.token?.prefijo ?? null, fecha: a.fecha, metodo: a.metodo, ruta: a.ruta, scope: a.scope, status: a.status, duracionMs: a.duracionMs, ip: a.ip, userAgent: a.userAgent })) });
}
router.get('/accesos', ...admin, asyncHandler(listarAccesos));
router.get('/accesos/lista', ...admin, asyncHandler(listarAccesos));
module.exports = router;
