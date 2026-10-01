const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./bajas.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/motivos', authJwt, controller.motivos);
router.get('/:id', authJwt, controller.obtener);
router.post('/', authJwt, requireRole('admin', 'farmaceutico'), controller.crear);

module.exports = router;
