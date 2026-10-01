const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./odontologia.controller');

const router = Router();

router.get('/consultas', authJwt, controller.listarConsultas);
router.post('/consultas', authJwt, controller.crearConsulta);
router.patch('/consultas/:id/odontograma', authJwt, controller.actualizarOdontograma);
router.patch('/consultas/:id', authJwt, controller.actualizarConsulta);

module.exports = router;
