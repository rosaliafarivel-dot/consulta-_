const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./proveedores.controller');

const router = Router();
const puedeEscribir = requireRole('admin', 'farmaceutico');

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, puedeEscribir, controller.crear);
router.put('/:id', authJwt, puedeEscribir, controller.actualizar);

module.exports = router;
