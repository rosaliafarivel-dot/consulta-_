const { readFile } = require('node:fs/promises');
const { homedir } = require('node:os');
const { join } = require('node:path');
const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const multer = require('multer');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const { listarModulos } = require('../modulos/modulos.service');
const personas = require('../personas/personas.service');
const service = require('./carnets.service');
const firmas = require('./firmas-regionales.service');

const router = Router();

router.use(authJwt, asyncHandler(async (req, _res, next) => {
  const modulos = await listarModulos({ rolId: req.usuario.rolId, usuarioId: req.usuario.id });
  if (!req.usuario.rolId || !modulos.some(({ mdl_ruta }) => mdl_ruta === '/afiliacion')) {
    throw new ApiError(403, 'no_autorizado', 'No tiene acceso al módulo de Afiliación');
  }
  next();
}));

router.get('/buscar', asyncHandler(async (req, res) => {
  const { q, page, limit } = req.query;
  res.json({ data: await personas.listar({ q, page, limit, buscarCarnet: true }) });
}));

router.get('/bitacora', asyncHandler(async (req, res) => {
  res.json({ data: await service.bitacora(req.query) });
}));

router.get('/firma-afiliaciones', asyncHandler(async (_req, res) => {
  const ruta = process.env.INTEGRA_FIRMA_AFILIACIONES_ARCHIVO
    || join(homedir(), '.integra-private', 'firma-afiliaciones.png');
  res.set('Cache-Control', 'private, no-store');
  try {
    const firma = await readFile(ruta);
    res.type('png').send(firma);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    res.status(204).end();
  }
}));

router.get('/firmas', asyncHandler(async (_req, res) => {
  res.json({ data: await firmas.listar() });
}));

router.get('/firmas/:regional', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store').json({ data: await firmas.obtener(req.params.regional) });
}));

const archivoFirma = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: firmas.MAX_BYTES, files: 1, fields: 1, fieldSize: 1024 },
}).single('firma');

router.put('/firmas/:regional', requireRole('admin'), (req, res, next) => {
  archivoFirma(req, res, error => {
    if (!error) return next();
    return next(new ApiError(400, 'firma_invalida', 'Adjunte una firma PNG o JPEG de hasta 1 MB'));
  });
}, asyncHandler(async (req, res) => {
  res.json({ data: await firmas.guardar(req.params.regional, req.body?.jefeMedico, req.file?.buffer, req.usuario.id) });
}));

router.get('/titular/:id/kardex', asyncHandler(async (req, res) => {
  res.json({ data: await service.kardex(req.params.id) });
}));

router.post('/titular/:id/emisiones', asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.emitir(req.params.id, req.body ?? {}, req.usuario.id) });
}));

module.exports = router;
