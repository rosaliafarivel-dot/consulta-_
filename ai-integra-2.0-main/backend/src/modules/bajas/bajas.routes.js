const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./bajas.controller');

const router = Router();

// Las rutas fijas van antes que /:id, si no `catalogo` se lee como un id.
router.get('/catalogo', authJwt, controller.catalogo);
router.get('/vencimientos', authJwt, controller.vencimientos);
router.get('/', authJwt, controller.listar);
router.get('/:id', authJwt, controller.obtener);
router.post('/', authJwt, controller.crear);
router.post('/:id/anular', authJwt, controller.anular);
router.post('/prorrogas/:relacionId', authJwt, controller.prorrogar);

module.exports = router;
