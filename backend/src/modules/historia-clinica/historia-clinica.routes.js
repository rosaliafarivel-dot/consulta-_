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

// Tablero de inicio: sólo la actividad del propio usuario.
router.get('/dashboard', authJwt, controller.obtenerDashboard);

// Expediente completo y línea de tiempo (requieren consentimiento vigente).
router.get('/pacientes/:personaId/expediente', authJwt, controller.obtenerExpediente);
router.get('/pacientes/:personaId/linea-tiempo', authJwt, controller.obtenerLineaTiempo);

// Alergias y antecedentes del paciente (requieren consentimiento vigente).
router.get('/pacientes/:personaId/alergias', authJwt, controller.listarAlergias);
router.post('/pacientes/:personaId/alergias', authJwt, controller.crearAlergia);
router.patch('/alergias/:id', authJwt, controller.actualizarAlergia);
router.get('/pacientes/:personaId/antecedentes', authJwt, controller.listarAntecedentes);
router.post('/pacientes/:personaId/antecedentes', authJwt, controller.crearAntecedente);
router.patch('/antecedentes/:id', authJwt, controller.actualizarAntecedente);

module.exports = router;
