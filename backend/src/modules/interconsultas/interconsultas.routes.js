const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./interconsultas.controller');

const router = Router();

router.get('/', authJwt, controller.listar);
router.get('/referencias', authJwt, controller.listarReferencias);
router.post('/', authJwt, controller.crear);
router.patch('/:id/gestion', authJwt, controller.actualizarGestion);
router.post('/:id/documentos/derivacion', authJwt, controller.hojaDerivacionPdf);

module.exports = router;
