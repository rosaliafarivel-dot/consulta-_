const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./permisos.controller');

const router = Router();

router.put('/', authJwt, requireRole('admin'), controller.alternar);

module.exports = router;
