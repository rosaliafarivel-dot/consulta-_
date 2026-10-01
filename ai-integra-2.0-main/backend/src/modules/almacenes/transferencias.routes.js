const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./transferencias.controller');

const router = Router();
const puedeOperar = requireRole('admin', 'farmaceutico');

router.get('/', authJwt, controller.listar);
router.get('/:id', authJwt, controller.obtener);
router.post('/', authJwt, puedeOperar, controller.crear);
router.post('/:id/despachar', authJwt, puedeOperar, controller.despachar);
router.post('/:id/recibir', authJwt, puedeOperar, controller.recibir);
router.post('/:id/anular', authJwt, puedeOperar, controller.anular);

module.exports = router;
