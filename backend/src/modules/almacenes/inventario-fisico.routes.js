const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./inventario-fisico.controller');

const router = Router();
const puedeOperar = requireRole('admin', 'farmaceutico');

router.get('/', authJwt, controller.listar);
router.post('/mensual', authJwt, puedeOperar, controller.programarMensual);
router.post('/:id/iniciar', authJwt, puedeOperar, controller.iniciarProgramado);
router.get('/:id', authJwt, controller.obtener);
router.post('/', authJwt, puedeOperar, controller.abrir);
router.put('/:id/conteos', authJwt, puedeOperar, controller.conteos);
router.post('/:id/cerrar', authJwt, puedeOperar, controller.cerrar);
router.post('/:id/anular', authJwt, puedeOperar, controller.anular);

module.exports = router;
