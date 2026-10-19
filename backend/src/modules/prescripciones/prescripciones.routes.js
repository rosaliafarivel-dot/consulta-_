const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./prescripciones.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/codigo/:codigo', authJwt, controller.buscarPorCodigo);
router.post('/', authJwt, controller.emitir);
router.patch('/:id/dispensar', authJwt, controller.marcarDispensada);

module.exports = router;
