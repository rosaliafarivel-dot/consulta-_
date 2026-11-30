const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./bitacora.controller');

const router = Router();

// La bitácora es de solo lectura por API: se escribe únicamente desde los servicios de Almacenes.
router.get('/', authJwt, requireRole('admin', 'farmaceutico'), controller.listar);
router.get('/filtros', authJwt, requireRole('admin', 'farmaceutico'), controller.filtros);

module.exports = router;
