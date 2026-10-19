const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./fhir.controller');

const router = Router();

// Express (path-to-regexp) trata "$" como carácter especial en rutas string,
// así que la operación FHIR "$summary" se registra con una regexp literal.
router.get(/^\/Patient\/([^/]+)\/\$summary$/, authJwt, (req, res, next) => {
  req.params.id = req.params[0];
  next();
}, controller.obtenerResumenPaciente);
router.get('/Patient/:id', authJwt, controller.obtenerPaciente);
router.get('/Patient', authJwt, controller.buscarPaciente);
router.get('/Consent', authJwt, controller.listarConsents);
router.get('/Encounter', authJwt, controller.listarEncounters);
router.get('/Condition', authJwt, controller.listarConditions);
router.get('/MedicationRequest', authJwt, controller.listarMedicationRequests);
router.get('/Observation', authJwt, controller.listarObservations);
router.get('/DiagnosticReport', authJwt, controller.listarDiagnosticReports);
router.get('/AuditEvent', authJwt, controller.listarAuditEvents);

module.exports = router;
