const { Router } = require('express');
const { authJwt, requireRole, denyRole } = require('../../middleware/auth-jwt');
const { ROLES_GESTION } = require('../../utils/vehiculos');
const controller = require('./asignaciones-vehiculo.controller');

const router = Router();

router.get('/', authJwt, denyRole('chofer'), controller.listar);
router.get('/:id', authJwt, denyRole('chofer'), controller.obtener);
router.post('/', authJwt, requireRole(...ROLES_GESTION), controller.crear);
router.put('/:id/cerrar', authJwt, requireRole(...ROLES_GESTION), controller.cerrar);

module.exports = router;
