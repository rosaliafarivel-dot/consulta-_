const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./quirurgico.controller');

const router = Router();

router.get('/quirofanos', authJwt, controller.listarQuirofanos);
router.post('/quirofanos', authJwt, controller.crearQuirofano);
router.patch('/quirofanos/:id', authJwt, controller.actualizarQuirofano);
router.delete('/quirofanos/:id', authJwt, controller.eliminarQuirofano);
router.get('/programacion', authJwt, controller.listarProgramacion);
router.post('/programacion', authJwt, controller.crearCirugia);
router.put('/programacion/:id', authJwt, controller.actualizarCirugia);
router.delete('/programacion/:id', authJwt, controller.eliminarCirugia);
router.patch('/programacion/:id/iniciar', authJwt, controller.iniciarCirugia);
router.patch('/programacion/:id/finalizar', authJwt, controller.finalizarCirugia);
router.patch('/programacion/:id/cancelar', authJwt, controller.cancelarCirugia);
router.patch('/programacion/:id/nota-operatoria', authJwt, controller.registrarNotaOperatoria);
router.get('/preoperatorio', authJwt, controller.listarPreoperatorio);
router.patch('/preoperatorio/:id/items/:indice', authJwt, controller.actualizarItemPreop);
router.get('/postoperatorio', authJwt, controller.listarPostoperatorio);
router.patch('/postoperatorio/:id/alta', authJwt, controller.darAltaPostoperatorio);

module.exports = router;
