const { Router } = require('express');
const { authJwt, requireRole, denyRole } = require('../../middleware/auth-jwt');
const { ROLES_GESTION } = require('../../utils/vehiculos');
const controller = require('./salidas-vehiculo.controller');

const router = Router();

router.get('/', authJwt, denyRole('chofer'), controller.listar);
router.get('/disponibles', authJwt, denyRole('chofer'), controller.asignacionesDisponibles); // antes de /:id
router.get('/:id', authJwt, denyRole('chofer'), controller.obtener);
router.post('/', authJwt, requireRole(...ROLES_GESTION), controller.crear);
router.post('/:id/entrada', authJwt, requireRole(...ROLES_GESTION), controller.registrarEntrada);

module.exports = router;
