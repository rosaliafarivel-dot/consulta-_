const { Router } = require('express');
const { authJwt, requireRole, denyRole } = require('../../middleware/auth-jwt');
const { ROLES_GESTION } = require('../../utils/vehiculos');
const controller = require('./conductores.controller');

const router = Router();

router.get('/cuentas-chofer', authJwt, requireRole(...ROLES_GESTION), controller.listarCuentasChofer);
router.get('/', authJwt, denyRole('chofer'), controller.listar);
router.get('/:id', authJwt, denyRole('chofer'), controller.obtener);
router.post('/', authJwt, requireRole(...ROLES_GESTION), controller.crear);
router.put('/:id', authJwt, requireRole(...ROLES_GESTION), controller.actualizar);
router.put('/:id/estado', authJwt, requireRole(...ROLES_GESTION), controller.cambiarEstado);

module.exports = router;
