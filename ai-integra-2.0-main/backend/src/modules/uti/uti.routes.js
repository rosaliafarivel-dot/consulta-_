const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./uti.controller');

const router = Router();

router.get('/camas', authJwt, controller.listarCamas);
router.post('/camas', authJwt, controller.crearCama);
router.delete('/camas/:id', authJwt, controller.eliminarCama);
router.patch('/camas/:id/admitir', authJwt, controller.admitirPaciente);
router.patch('/camas/:id/alta', authJwt, controller.darDeAlta);
router.patch('/camas/:id', authJwt, controller.actualizarDatos);
router.get('/monitoreo', authJwt, controller.listarMonitoreo);
router.get('/equipos', authJwt, controller.listarEquipos);
router.post('/equipos', authJwt, controller.crearEquipo);
router.patch('/equipos/:id', authJwt, controller.actualizarEquipo);
router.delete('/equipos/:id', authJwt, controller.eliminarEquipo);

module.exports = router;
