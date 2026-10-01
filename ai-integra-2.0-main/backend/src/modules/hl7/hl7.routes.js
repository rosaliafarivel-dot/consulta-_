const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./hl7.controller');

const router = Router();

// Bitácora de mensajes HL7 generados, con estado real de envío MLLP (ver
// hl7.service.js/mllp-client.js) cuando la interoperabilidad está habilitada.
router.get('/mensajes', authJwt, requireRole('admin'), controller.listarMensajes);
router.post('/mensajes/:id/reenviar', authJwt, requireRole('admin'), controller.reenviarMensaje);

router.get('/configuracion', authJwt, requireRole('admin'), controller.obtenerConfiguracion);
router.put('/configuracion', authJwt, requireRole('admin'), controller.actualizarConfiguracion);

module.exports = router;
