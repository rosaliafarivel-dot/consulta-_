const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./almacenes.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);
router.get('/reportes', authJwt, controller.obtenerReporte);

module.exports = router;
