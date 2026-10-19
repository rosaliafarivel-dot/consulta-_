const { Router } = require('express');
const express = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./dicom.controller');

const router = Router();

// Body raw (no JSON) solo para las rutas STOW-RS: reciben
// multipart/related con bytes DICOM crudos, no pasan por express.json().
const rawDicom = express.raw({ type: 'multipart/related', limit: '50mb' });

// QIDO-RS (DICOMweb), solo lectura de metadata.
router.get('/studies', authJwt, controller.listarStudies);

// STOW-RS: recepción real de instancias DICOM (gateada por
// ConfiguracionInteroperabilidad.dicomHabilitado, ver dicom.service.js).
router.post('/studies', authJwt, rawDicom, controller.recibirStow);
router.post('/studies/:studyUid', authJwt, rawDicom, controller.recibirStow);

// WADO-RS: recuperación de bytes reales, siempre disponible (no gateada).
router.get('/studies/:studyUid/series/:seriesUid/instances/:sopUid', authJwt, controller.recuperarInstancia);
// Alias no estándar de conveniencia (bytes DICOM crudos, sin envoltorio multipart).
router.get('/studies/:studyUid/series/:seriesUid/instances/:sopUid/raw', authJwt, controller.recuperarInstanciaRaw);

// Bitácora de intentos STOW-RS (recibidos y rechazados) — mismo nivel de acceso que /hl7/mensajes.
router.get('/eventos', authJwt, requireRole('admin'), controller.listarEventos);

module.exports = router;
