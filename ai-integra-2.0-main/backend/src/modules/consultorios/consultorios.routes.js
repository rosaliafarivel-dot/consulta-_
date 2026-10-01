const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./consultorios.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);

module.exports = router;
