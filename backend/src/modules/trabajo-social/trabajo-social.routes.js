const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./trabajo-social.controller');

const router = Router();

router.get('/casos', authJwt, controller.listar);
router.post('/casos', authJwt, controller.crear);
router.get('/casos/:id', authJwt, controller.obtener);
router.patch('/casos/:id/estado', authJwt, controller.actualizarEstado);
router.post('/casos/:id/seguimiento', authJwt, controller.agregarSeguimiento);
router.post('/casos/:id/derivaciones', authJwt, controller.crearDerivacion);
router.patch('/derivaciones/:id', authJwt, controller.actualizarDerivacion);

module.exports = router;
