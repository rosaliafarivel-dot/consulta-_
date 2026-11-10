const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./rrhh.controller');
const fundaciones = require('./rrhh-fundaciones.controller');
const empleados = require('../rrhh-empleados/rrhh-empleados.routes');

const router = Router();
router.use(authJwt, requireRole('admin', 'rrhh'));

// Fundaciones institucionales. Las rutas específicas van antes de /:id de
// otros recursos para conservar una API explícita y fácil de auditar.
router.get('/catalogos', fundaciones.listarCatalogos);
router.post('/catalogos/:tipo', fundaciones.crearCatalogo);
router.put('/catalogos/:tipo/:id', fundaciones.actualizarCatalogo);
router.get('/feriados', fundaciones.listarFeriados);
router.post('/feriados', fundaciones.crearFeriado);
router.put('/feriados/:id', fundaciones.actualizarFeriado);
router.put('/configuracion-asistencia', fundaciones.actualizarConfiguracionAsistencia);
router.get('/auditoria', fundaciones.listarAuditoria);

// La ficha integral conserva estas URL para no romper la pantalla inicial de
// RRHH, pero ahora incluye regional, modalidad, contrato y supervisores.
router.use('/empleados', empleados);
router.get('/contratos', controller.listarContratos);
router.post('/contratos', controller.crearContrato);
router.get('/asistencias', controller.listarAsistencias);
router.post('/asistencias', controller.registrarAsistencia);
router.get('/vacaciones', controller.listarVacaciones);
router.post('/vacaciones', controller.solicitarVacacion);
router.put('/vacaciones/:id', controller.resolverVacacion);
module.exports = router;
