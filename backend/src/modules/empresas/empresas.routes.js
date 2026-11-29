const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./empresas.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/actividades-economicas', authJwt, controller.listarActividades);
router.get('/numero-patronal-previsto', authJwt, controller.previsualizarPatronal);
router.post('/', authJwt, controller.crear);
router.put('/:id', authJwt, controller.actualizar);

module.exports = router;
