const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./rrhh.controller');
const fundaciones = require('./rrhh-fundaciones.controller');
const avanzado = require('./rrhh-avanzado.controller');
const empleados = require('../rrhh-empleados/rrhh-empleados.routes');

const asyncHandler = require('../../middleware/async-handler');
const { sesionPersonal } = require('./control-personal');
const router = Router();
router.use(authJwt, requireRole('admin', 'rrhh'));

// Fundaciones institucionales. Las rutas específicas van antes de /:id de
// otros recursos para conservar una API explícita y fácil de auditar.
router.get('/control-personal/sesion', asyncHandler(sesionPersonal));
router.get('/catalogos', fundaciones.listarCatalogos);
router.post('/catalogos/:tipo', fundaciones.crearCatalogo);
router.put('/catalogos/:tipo/:id', fundaciones.actualizarCatalogo);
router.get('/feriados', fundaciones.listarFeriados);
router.post('/feriados', fundaciones.crearFeriado);
router.put('/feriados/:id', fundaciones.actualizarFeriado);
router.put('/configuracion-asistencia', fundaciones.actualizarConfiguracionAsistencia);
router.get('/auditoria', fundaciones.listarAuditoria);

// Flujos operativos complementarios del módulo de Personal. Se mantienen
// independientes de la historia clínica y de los contratos básicos.
router.get('/dashboard', avanzado.resumen);
router.get('/expedientes', avanzado.listarExpedientes);
router.post('/expedientes', avanzado.crearExpediente);
router.put('/expedientes/:id/estado', avanzado.estadoExpediente);
router.get('/licencias', avanzado.listarPermisos);
router.post('/licencias', avanzado.crearPermiso);
router.put('/licencias/:id/estado', avanzado.estadoPermiso);
router.get('/cit', avanzado.listarCit);
router.post('/cit', avanzado.crearCit);
router.put('/cit/:id/estado', avanzado.estadoCit);
router.get('/adendas', avanzado.listarAdendas);
router.post('/adendas', avanzado.crearAdenda);
router.put('/adendas/:id/estado', avanzado.estadoAdenda);
router.get('/consultoria/informes', avanzado.listarInformes);
router.post('/consultoria/informes', avanzado.crearInforme);
router.put('/consultoria/informes/:id/estado', avanzado.estadoInforme);
router.get('/declaraciones-juradas', avanzado.listarDeclaraciones);
router.post('/declaraciones-juradas', avanzado.crearDeclaracion);
router.put('/declaraciones-juradas/:id/estado', avanzado.estadoDeclaracion);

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
