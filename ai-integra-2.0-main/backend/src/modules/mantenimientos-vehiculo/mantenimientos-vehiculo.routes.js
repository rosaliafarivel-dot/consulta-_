const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const { ROLES_GESTION } = require('../../utils/vehiculos');
const controller = require('./mantenimientos-vehiculo.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/vehiculos-disponibles', authJwt, controller.vehiculosDisponibles); // antes de /:id
router.get('/:id', authJwt, controller.obtener);
router.post('/', authJwt, requireRole(...ROLES_GESTION), controller.crear);
router.post('/:id/repuestos', authJwt, requireRole(...ROLES_GESTION), controller.registrarRepuesto);
router.put('/:id/cerrar', authJwt, requireRole(...ROLES_GESTION), controller.cerrar);

module.exports = router;
