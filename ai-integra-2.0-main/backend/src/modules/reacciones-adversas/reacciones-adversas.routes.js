const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./reacciones-adversas.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.post('/', authJwt, controller.crear);
router.patch('/:id', authJwt, controller.actualizarSeguimiento);

module.exports = router;
