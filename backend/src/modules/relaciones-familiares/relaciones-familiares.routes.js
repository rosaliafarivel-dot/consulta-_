const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./relaciones-familiares.controller');

const router = Router();
const puedeEscribir = requireRole('admin', 'recepcionista');

router.get('/', authJwt, controller.listar);
router.get('/:id/auditoria', authJwt, controller.auditoriaDe);
router.post('/', authJwt, puedeEscribir, controller.crear);
router.patch('/:id/estado', authJwt, puedeEscribir, controller.cambiarEstado);
router.post('/:id/acreditar', authJwt, puedeEscribir, controller.acreditar);
router.post('/:id/terminar', authJwt, puedeEscribir, controller.terminar);

module.exports = router;
