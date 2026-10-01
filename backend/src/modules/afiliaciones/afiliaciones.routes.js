const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./afiliaciones.controller');

const router = Router();
const puedeEscribir = requireRole('admin', 'recepcionista');

router.get('/persona/:personaId', authJwt, controller.historial);
router.get('/persona/:personaId/vigente', authJwt, controller.vigente);
router.get('/:id/auditoria', authJwt, controller.auditoriaDe);
router.post('/', authJwt, puedeEscribir, controller.crear);
router.put('/:id', authJwt, puedeEscribir, controller.actualizar);
router.post('/persona/:personaId/cambiar-empleador', authJwt, puedeEscribir, controller.cambiarEmpleador);
router.post('/persona/:personaId/desafiliar', authJwt, puedeEscribir, controller.desafiliar);

module.exports = router;
