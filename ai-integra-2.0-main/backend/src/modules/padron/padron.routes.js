const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./padron.controller');

const router = Router();

router.get('/totales', authJwt, controller.totales);
router.get('/monitor/ultima-declaracion', authJwt, requireRole('admin', 'asuss'), controller.ultima);
router.post('/monitor/enviar', authJwt, requireRole('admin', 'asuss'), controller.enviar);

module.exports = router;
