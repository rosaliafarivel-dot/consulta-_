const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./epidemiologia.controller');

const router = Router();

router.get('/catalogo', authJwt, controller.listarCatalogo);
router.post('/catalogo', authJwt, requireRole('admin'), controller.crearCatalogo);
router.put('/catalogo/:id', authJwt, requireRole('admin'), controller.actualizarCatalogo);

router.get('/notificaciones', authJwt, controller.listarNotificaciones);
router.post('/notificaciones', authJwt, controller.crearNotificacion);
router.patch('/notificaciones/:id/estado', authJwt, controller.actualizarEstadoNotificacion);

module.exports = router;
