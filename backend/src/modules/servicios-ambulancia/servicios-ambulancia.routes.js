const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./servicios-ambulancia.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);
router.patch('/:id/finalizar', authJwt, controller.finalizar);
router.patch('/:id/cancelar', authJwt, controller.cancelar);

module.exports = router;
