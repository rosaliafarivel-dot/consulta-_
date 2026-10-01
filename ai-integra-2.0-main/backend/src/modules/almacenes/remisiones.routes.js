const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./remisiones.controller');

const router = Router();

router.get('/', authJwt, controller.listarCabeceras);
router.get('/detalle', authJwt, controller.listarDetalles);
router.post('/', authJwt, controller.crear);
router.patch('/:id/estado', authJwt, controller.actualizarEstado);
router.post('/:id/detalle', authJwt, controller.agregarDetalle);
router.delete('/detalle/:id', authJwt, controller.eliminarDetalle);

module.exports = router;
