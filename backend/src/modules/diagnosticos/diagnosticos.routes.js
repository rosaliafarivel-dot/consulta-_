const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./diagnosticos.controller');

const router = Router();

router.get('/', authJwt, controller.listar);

module.exports = router;
