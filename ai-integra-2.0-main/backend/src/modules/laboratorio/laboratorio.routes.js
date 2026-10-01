const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./laboratorio.controller');

const router = Router();

router.get('/catalogo', authJwt, controller.listarCatalogo);
router.get('/solicitudes', authJwt, controller.listarSolicitudes);
router.post('/solicitudes', authJwt, controller.agregarSolicitud);
router.patch('/solicitudes/:id/cancelar', authJwt, controller.cancelarSolicitud);
router.get('/muestras', authJwt, controller.listarMuestras);
router.patch('/muestras/:id/tomar', authJwt, controller.tomarMuestra);
router.patch('/muestras/:id/rechazar', authJwt, controller.rechazarMuestra);
router.get('/resultados', authJwt, controller.listarResultados);
router.post('/solicitudes/:solicitudId/resultado', authJwt, controller.registrarResultado);
router.patch('/resultados/:id/validar', authJwt, controller.validarResultado);

module.exports = router;
