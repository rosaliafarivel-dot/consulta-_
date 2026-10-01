const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./farmacia.controller');

const router = Router();

router.get('/reportes', authJwt, controller.obtenerReporte);

module.exports = router;
