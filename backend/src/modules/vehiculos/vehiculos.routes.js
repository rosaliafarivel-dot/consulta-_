const { Router } = require('express');
const { authJwt, requireRole, denyRole } = require('../../middleware/auth-jwt');
const { ROLES_GESTION } = require('../../utils/vehiculos');
const controller = require('./vehiculos.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/resumen', authJwt, denyRole('chofer'), controller.resumen); // antes de /:id
router.put('/:id/ubicacion', authJwt, requireRole(...ROLES_GESTION, 'chofer'), controller.actualizarUbicacion);
router.get('/:id', authJwt, controller.obtener);
router.post('/', authJwt, requireRole(...ROLES_GESTION), controller.crear);
router.put('/:id', authJwt, requireRole(...ROLES_GESTION), controller.actualizar);

module.exports = router;
