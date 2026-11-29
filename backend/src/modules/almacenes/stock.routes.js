const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./stock.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/resumen', authJwt, controller.resumen);
router.get('/vencimientos', authJwt, controller.vencimientos);
router.get('/kardex', authJwt, controller.kardex);
router.get('/buscar', authJwt, controller.buscar);
router.get('/reposicion', authJwt, controller.reposicion);
router.get('/minimos', authJwt, controller.listarMinimos);
router.put('/minimos', authJwt, requireRole('admin', 'farmaceutico'), controller.guardarMinimo);
router.delete('/minimos/:id', authJwt, requireRole('admin', 'farmaceutico'), controller.eliminarMinimo);
router.post('/ajustes', authJwt, requireRole('admin', 'farmaceutico'), controller.ajustar);

module.exports = router;
