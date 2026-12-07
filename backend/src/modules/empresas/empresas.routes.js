const { Router, json } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const { afiliadosParaPlanilla, desafiliar } = require('./empresas.service');
const controller = require('./empresas.controller');
const { importarPlanilla, listarPlanillaGuardada, recuperarCarga } = require('./planilla-afiliacion.service');
const { reporteBajasTemporales } = require('./reporte-bajas-temporales.service');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/reportes/bajas-temporales', authJwt, asyncHandler(async (req, res) => {
  const data = await reporteBajasTemporales(req.query.gestion, req.query.mesHasta);
  res.set('Cache-Control', 'no-store').json({ data });
}));
router.get('/:id/planilla-afiliacion', authJwt, requireRole('admin', 'recepcionista'), asyncHandler(async (req, res) => {
  res.json({ data: await afiliadosParaPlanilla(req.params.id, req) });
}));
router.get('/:id/planilla-afiliacion/guardada', authJwt, requireRole('admin', 'recepcionista'), asyncHandler(async (req, res) => {
  const data = req.query.vista === 'carga' ? await recuperarCarga(req.params.id, req) : await listarPlanillaGuardada(req.params.id, req);
  res.set('Cache-Control', 'private, no-store').json({ data });
}));
router.post('/:id/planilla-afiliacion', authJwt, requireRole('admin', 'recepcionista'), json({ limit: '10mb' }), asyncHandler(async (req, res) => {
  res.json({ data: await importarPlanilla(req.params.id, req.body?.filas, req, req.body?.archivo) });
}));
router.get('/actividades-economicas', authJwt, controller.listarActividades);
router.get('/actividades-caeb', authJwt, controller.listarCaeb);
router.get('/numero-patronal-previsto', authJwt, controller.previsualizarPatronal);
router.post('/', authJwt, controller.crear);
router.put('/:id', authJwt, controller.actualizar);
router.post('/:id/desafiliacion', authJwt, requireRole('admin', 'asuss'), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await desafiliar(req.params.id, req.body, req.usuario.id) });
}));

module.exports = router;
