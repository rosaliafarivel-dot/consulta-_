const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./reservas.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);
router.patch('/:id/estado', authJwt, controller.actualizarEstado);
router.patch('/:id/reprogramar', authJwt, controller.reprogramar);

module.exports = router;
