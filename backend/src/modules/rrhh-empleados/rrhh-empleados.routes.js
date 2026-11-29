const { Router } = require('express');
const controller = require('./rrhh-empleados.controller');

const router = Router();
router.get('/', controller.listar);
router.get('/catalogos', controller.catalogos);
router.post('/', controller.crear);
router.get('/:id', controller.obtener);
router.put('/:id', controller.actualizar);
router.put('/:id/supervisores', controller.supervisores);
module.exports = router;
