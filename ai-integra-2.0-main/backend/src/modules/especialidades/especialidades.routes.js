const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./especialidades.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);
router.put('/:id', authJwt, controller.actualizar);

module.exports = router;
