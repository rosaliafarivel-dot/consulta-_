const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const { afiliadosParaPlanilla, desafiliar } = require('./empresas.service');
const controller = require('./empresas.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/:id/planilla-afiliacion', authJwt, requireRole('admin', 'recepcionista'), asyncHandler(async (req, res) => {
  res.json({ data: await afiliadosParaPlanilla(req.params.id, req) });
}));
router.get('/actividades-economicas', authJwt, controller.listarActividades);
router.get('/numero-patronal-previsto', authJwt, controller.previsualizarPatronal);
router.post('/', authJwt, controller.crear);
router.put('/:id', authJwt, controller.actualizar);
router.post('/:id/desafiliacion', authJwt, requireRole('admin', 'asuss'), asyncHandler(async (req, res) => {
  res.status(201).json({ data: await desafiliar(req.params.id, req.body, req.usuario.id) });
}));

module.exports = router;
