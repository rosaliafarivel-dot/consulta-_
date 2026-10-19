const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./imagenologia.controller');

const router = Router();

router.get('/equipos', authJwt, controller.listarEquipos);
router.get('/solicitudes', authJwt, controller.listarSolicitudes);
router.post('/solicitudes', authJwt, controller.crear);
router.patch('/solicitudes/:id/cancelar', authJwt, controller.cancelarSolicitud);
router.get('/programacion', authJwt, controller.listarProgramacion);
router.post('/solicitudes/:solicitudId/programar', authJwt, controller.programar);
router.get('/informes', authJwt, controller.listarInformes);
router.post('/solicitudes/:solicitudId/informe', authJwt, controller.crearInforme);
router.patch('/informes/:id/firmar', authJwt, controller.firmarInforme);

module.exports = router;
