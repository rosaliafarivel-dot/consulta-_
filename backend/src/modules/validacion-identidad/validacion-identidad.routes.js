const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./validacion-identidad.controller');

const router = Router();

router.get('/saneamiento', authJwt, controller.saneamiento);
router.get('/persona/:personaId', authJwt, controller.historial);
router.post('/persona/:personaId', authJwt, requireRole('admin', 'recepcionista'), controller.validar);

module.exports = router;
