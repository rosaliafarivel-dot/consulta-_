const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./emergencias.controller');

const router = Router();

router.get('/triaje', authJwt, controller.listarTriaje);
router.post('/triaje', authJwt, controller.registrarIngreso);
router.post('/triaje/manual', authJwt, controller.crearTriajeManual);
router.patch('/triaje/:id/iniciar-atencion', authJwt, controller.iniciarAtencion);
router.patch('/triaje/:id/atencion', authJwt, controller.registrarAtencion);
router.get('/observacion', authJwt, controller.listarObservacion);
router.post('/triaje/:id/observacion', authJwt, controller.moverAObservacion);
router.patch('/observacion/:id/estado', authJwt, controller.actualizarEstadoObservacion);
router.patch('/observacion/:id/alta', authJwt, controller.darDeAlta);
router.get('/recursos', authJwt, controller.listarRecursos);

module.exports = router;
