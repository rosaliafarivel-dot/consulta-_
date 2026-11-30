const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./internacion.controller');

const router = Router();

router.get('/camas', authJwt, controller.listarCamas);
router.get('/pacientes', authJwt, controller.listarPacientes);
router.patch('/pacientes/:id/cuaderno', authJwt, controller.actualizarDatosCuaderno);
router.post('/pacientes/desde-emergencia', authJwt, controller.crearDesdeEmergencia);
router.post('/pacientes/ingreso-directo', authJwt, controller.crearIngresoDirecto);
router.get('/evoluciones', authJwt, controller.listarEvoluciones);
router.post('/evoluciones', authJwt, controller.crearEvolucion);
router.get('/dietas', authJwt, controller.listarDietas);
router.patch('/dietas/:id', authJwt, controller.actualizarDieta);
router.get('/kardex', authJwt, controller.listarKardex);
router.patch('/kardex/:pacienteId/:medicamentoIndex', authJwt, controller.actualizarKardexItem);
router.get('/solicitudes-alta', authJwt, controller.listarSolicitudesAlta);
router.patch('/solicitudes-alta/:id/procesar', authJwt, controller.procesarAlta);

module.exports = router;
