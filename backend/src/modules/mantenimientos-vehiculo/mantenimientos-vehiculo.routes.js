const { Router } = require('express');
const { authJwt, requireRole, denyRole } = require('../../middleware/auth-jwt');
const { ROLES_GESTION } = require('../../utils/vehiculos');
const controller = require('./mantenimientos-vehiculo.controller');

const router = Router();

router.get('/', authJwt, denyRole('chofer'), controller.listar);
router.get('/vehiculos-disponibles', authJwt, denyRole('chofer'), controller.vehiculosDisponibles); // antes de /:id
router.get('/:id', authJwt, denyRole('chofer'), controller.obtener);
router.post('/', authJwt, requireRole(...ROLES_GESTION), controller.crear);
router.post('/:id/repuestos', authJwt, requireRole(...ROLES_GESTION), controller.registrarRepuesto);
router.put('/:id/cerrar', authJwt, requireRole(...ROLES_GESTION), controller.cerrar);

module.exports = router;
