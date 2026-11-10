const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const recibosController = require('../cotizaciones/recibos.controller');

const router = Router();

// * GET /api/recibos/:id (Datos del recibo)
router.get('/:id', recibosController.obtenerRecibo);

// * GET /api/recibos/planilla/:planillaId (Recibo asociado a una planilla)
router.get('/planilla/:planillaId', recibosController.obtenerReciboPorPlanilla);

// * GET /api/recibos/:id/pdf (Vistas imprimibles oficiales: RECIBO APORTES y RECIBO OFICIAL)
router.get('/:id/pdf', recibosController.descargarPdfOImprimir);

// * GET /api/recibos/:id/excel (Descarga oficial Excel con hojas 'RECIBO APORTES' y 'RECIBO OFICIAL')
router.get('/:id/excel', recibosController.descargarExcel);

module.exports = router;

