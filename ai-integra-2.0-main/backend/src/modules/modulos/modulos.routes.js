const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./modulos.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/:id/menus', authJwt, controller.menusDeModulo);

module.exports = router;
