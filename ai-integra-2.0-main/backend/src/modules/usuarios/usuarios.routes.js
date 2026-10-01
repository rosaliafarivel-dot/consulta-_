const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./usuarios.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, requireRole('admin'), controller.crear);
router.put('/:id', authJwt, requireRole('admin'), controller.actualizar);

module.exports = router;
