const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./historia-clinica.controller');

const router = Router();

router.get('/trazabilidad', authJwt, controller.listarTrazabilidad);
router.get('/resumen/:personaId', authJwt, controller.obtenerResumenClinico);

// Consentimiento de acceso (formaliza el flujo QR "Solicitar Autorización").
router.post('/consentimientos', authJwt, controller.crearConsentimiento);
router.get('/consentimientos/:id', authJwt, controller.obtenerConsentimiento);
router.patch('/consentimientos/:id/otorgar', authJwt, controller.otorgarConsentimiento);
router.patch('/consentimientos/:id/rechazar', authJwt, controller.rechazarConsentimiento);

module.exports = router;
