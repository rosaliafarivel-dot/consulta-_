const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./empresas.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/:id', authJwt, controller.obtener);
router.post('/', authJwt, controller.crear);
router.put('/:id', authJwt, controller.actualizar);

module.exports = router;
