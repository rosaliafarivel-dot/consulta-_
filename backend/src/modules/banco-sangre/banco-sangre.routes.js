const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./banco-sangre.controller');

const router = Router();

router.get('/donantes', authJwt, controller.listarDonantes);
router.post('/donantes', authJwt, controller.crearDonante);

router.get('/unidades', authJwt, controller.listarUnidades);
router.post('/unidades', authJwt, controller.ingresarUnidad);
router.patch('/unidades/:id/descartar', authJwt, controller.descartarUnidad);

router.get('/solicitudes', authJwt, controller.listarSolicitudes);
router.post('/solicitudes', authJwt, controller.crearSolicitud);
router.patch('/solicitudes/:id/autorizar', authJwt, controller.autorizarSolicitud);
router.patch('/solicitudes/:id/transfundir', authJwt, controller.transfundir);
router.patch('/solicitudes/:id/cancelar', authJwt, controller.cancelarSolicitud);

module.exports = router;
