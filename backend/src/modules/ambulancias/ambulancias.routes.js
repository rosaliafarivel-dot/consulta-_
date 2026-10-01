const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./ambulancias.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);
router.put('/:id', authJwt, controller.actualizar);
router.put('/:id/ubicacion', authJwt, controller.actualizarUbicacion);

router.get('/personal', authJwt, controller.listarPersonal);
router.post('/personal', authJwt, controller.crearPersonal);
router.put('/personal/:id', authJwt, controller.actualizarPersonal);

router.get('/programacion', authJwt, controller.listarProgramacion);
router.get('/programacion-vehiculos', authJwt, controller.listarProgramacionVehiculos);
router.post('/programacion-vehiculos/:vehiculoId', authJwt, controller.crearProgramacionVehiculo);
router.post('/:ambulanciaId/programacion', authJwt, controller.crearProgramacion);
router.put('/programacion/:id', authJwt, controller.actualizarProgramacion);
router.delete('/programacion/:id', authJwt, controller.eliminarProgramacion);

module.exports = router;
