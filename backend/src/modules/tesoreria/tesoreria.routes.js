const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const recibosController = require('../cotizaciones/recibos.controller');

const router = Router();

// * GET /api/tesoreria/recibos
router.get('/recibos', recibosController.listarRecibosTesoreria);

// * GET /api/tesoreria/pendientes (Recibos con pago reportado listos para conciliar)
router.get('/pendientes', authJwt, (req, res, next) => {
  req.query.estado = req.query.estado || 'PAGADO';
  recibosController.listarRecibosTesoreria(req, res, next);
});

// * POST /api/tesoreria/recibo-oficial/emitir
router.post('/recibo-oficial/emitir', authJwt, recibosController.emitirReciboOficial);

module.exports = router;

