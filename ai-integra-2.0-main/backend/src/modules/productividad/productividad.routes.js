const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./productividad.controller');

const router = Router();

router.get('/capacidad-instalada', authJwt, controller.capacidadInstalada);
router.get('/indicadores-periodo', authJwt, controller.indicadoresPeriodo);
router.get('/por-medico', authJwt, controller.productividadPorMedico);
router.get('/inasistencias-por-motivo', authJwt, controller.inasistenciasPorMotivo);

module.exports = router;
