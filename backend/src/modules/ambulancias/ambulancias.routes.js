const { Router } = require('express');
const { authJwt, requireRole, denyRole } = require('../../middleware/auth-jwt');
const { ROLES_GESTION } = require('../../utils/vehiculos');
const controller = require('./ambulancias.controller');

const router = Router();

router.get('/', authJwt, denyRole('chofer'), controller.listar);
router.post('/', authJwt, requireRole(...ROLES_GESTION), controller.crear);
router.put('/:id', authJwt, requireRole(...ROLES_GESTION), controller.actualizar);
router.put('/:id/ubicacion', authJwt, requireRole(...ROLES_GESTION), controller.actualizarUbicacion);

router.get('/personal', authJwt, denyRole('chofer'), controller.listarPersonal);
router.post('/personal', authJwt, requireRole(...ROLES_GESTION), controller.crearPersonal);
router.put('/personal/:id', authJwt, requireRole(...ROLES_GESTION), controller.actualizarPersonal);

router.get('/programacion', authJwt, denyRole('chofer'), controller.listarProgramacion);
router.get('/programacion-vehiculos', authJwt, denyRole('chofer'), controller.listarProgramacionVehiculos);
router.post('/programacion-vehiculos/:vehiculoId', authJwt, requireRole(...ROLES_GESTION), controller.crearProgramacionVehiculo);
router.post('/:ambulanciaId/programacion', authJwt, requireRole(...ROLES_GESTION), controller.crearProgramacion);
router.put('/programacion/:id', authJwt, requireRole(...ROLES_GESTION), controller.actualizarProgramacion);
router.delete('/programacion/:id', authJwt, requireRole(...ROLES_GESTION), controller.eliminarProgramacion);

module.exports = router;
