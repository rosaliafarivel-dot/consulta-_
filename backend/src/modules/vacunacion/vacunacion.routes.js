const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./vacunacion.controller');

const router = Router();

router.get('/catalogo', authJwt, controller.listarCatalogo);
router.post('/catalogo', authJwt, requireRole('admin'), controller.crearVacuna);
router.put('/catalogo/:id', authJwt, requireRole('admin'), controller.actualizarVacuna);

router.get('/aplicaciones', authJwt, controller.listarAplicaciones);
router.post('/aplicaciones', authJwt, controller.registrarAplicacion);
router.patch('/aplicaciones/:id/anular', authJwt, controller.anularAplicacion);

module.exports = router;
