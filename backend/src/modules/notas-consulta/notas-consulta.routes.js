const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./notas-consulta.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);

module.exports = router;
