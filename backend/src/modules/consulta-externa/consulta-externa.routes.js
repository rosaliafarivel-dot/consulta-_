const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const controller = require('./consulta-externa.controller');

const router = Router();

router.get('/afiliado/:personaId/estado', authJwt, controller.estadoAfiliado);
router.post('/admision-directa', authJwt, controller.admisionDirectaAfiliado);
router.post('/dm11/emitir', authJwt, controller.emitirDm11);
router.post('/transferencia/emitir', authJwt, controller.emitirTransferencia);
router.get('/carpetas-garantia', authJwt, controller.listarCarpetasGarantia);
router.post('/carpetas-garantia/abrir', authJwt, controller.abrirCarpetaGarantia);
router.post('/carpetas-garantia/:id/devolver-carnet', authJwt, controller.devolverCarnetGarantia);
router.post('/carpetas-garantia/:id/documentos/comprobante', authJwt, controller.comprobanteGarantiaPdf);
router.get('/consultores-externos', authJwt, controller.listarConsultoresExternos);
router.post('/consultores-externos', authJwt, controller.crearConsultorExterno);
router.patch('/consultores-externos/:id', authJwt, controller.actualizarConsultorExterno);

module.exports = router;
