const { Router, json } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const { afiliadosParaPlanilla, desafiliar } = require('./empresas.service');
const controller = require('./empresas.controller');
const { importarPlanilla, listarPlanillaGuardada, recuperarCarga } = require('./planilla-afiliacion.service');
const { reporteBajasTemporales } = require('./reporte-bajas-temporales.service');

const router = Router();
router.get('/reportes/cuadro-nacional/tablas', authJwt, asyncHandler(async (req, res) => {
  const data = await require('./cuadros-afiliacion').tablas(req.query);
  res.set('Cache-Control', 'private, no-store').json({ data });
}));
router.get('/reportes/cuadro-nacional', authJwt, asyncHandler(async (req, res) => {
  const buffer = await require('./cuadros-afiliacion').generar(req.query);
  res.set('Cache-Control','private, no-store').type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(Buffer.from(buffer));
}));
const { avisoCotizacion } = require('./cotizacion-tardia.service');
router.get('/:id/cotizacion-tardia', authJwt, requireRole('admin', 'recepcionista', 'asuss'), asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store').json({ data: await avisoCotizacion(req.params.id) });
}));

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
