const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./rrhh.controller');

const router = Router();
router.use(authJwt, requireRole('admin'));
router.get('/empleados', controller.listarEmpleados);
router.post('/empleados', controller.crearEmpleado);
router.put('/empleados/:id', controller.actualizarEmpleado);
router.get('/contratos', controller.listarContratos);
router.post('/contratos', controller.crearContrato);
router.get('/asistencias', controller.listarAsistencias);
router.post('/asistencias', controller.registrarAsistencia);
router.get('/vacaciones', controller.listarVacaciones);
router.post('/vacaciones', controller.solicitarVacacion);
router.put('/vacaciones/:id', controller.resolverVacacion);
module.exports = router;
