const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./consentimientos-procedimiento.controller');

const router = Router();

router.get('/', authJwt, controller.listarPorOrigen);
router.post('/', authJwt, controller.crearConsentimiento);
router.patch('/:id/otorgar', authJwt, controller.otorgarConsentimiento);
router.patch('/:id/rechazar', authJwt, controller.rechazarConsentimiento);

module.exports = router;
