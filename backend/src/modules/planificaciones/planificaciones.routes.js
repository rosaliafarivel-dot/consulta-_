const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./planificaciones.controller');

const router = Router();

router.get('/disponibilidad', authJwt, controller.disponibilidad);
router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);
router.put('/:id', authJwt, controller.actualizar);
router.patch('/:id/estado', authJwt, controller.cambiarEstado);

module.exports = router;
