const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./bajas.controller');
const service = require('./bajas.service');
const asyncHandler = require('../../middleware/async-handler');

const router = Router();
const puedeSolicitarDesdeConsulta = requireRole('admin', 'medico');
const puedeValidarEnAfiliaciones = requireRole('admin', 'recepcionista');

router.get('/reportes/correlativos.xlsx', authJwt, asyncHandler(async (req, res) => {
  const archivo = await service.reporteCorrelativos(req.query);
  res.set('Cache-Control', 'private, no-store')
    .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    .attachment(`bajas-correlativos-${req.query.gestion}-${String(req.query.mes).padStart(2, '0')}.xlsx`)
    .send(Buffer.from(archivo));
}));

// Las rutas fijas van antes que /:id, si no `catalogo` se lee como un id.
router.get('/catalogo', authJwt, controller.catalogo);
router.get('/vencimientos', authJwt, controller.vencimientos);
router.get('/', authJwt, controller.listar);
router.post('/solicitudes', authJwt, puedeSolicitarDesdeConsulta, controller.solicitarValidacion);
router.get('/:id', authJwt, controller.obtener);
router.post('/:id/validar', authJwt, puedeValidarEnAfiliaciones, controller.validarSolicitud);
router.post('/:id/anular', authJwt, puedeValidarEnAfiliaciones, controller.anular);
router.post('/prorrogas/:relacionId', authJwt, controller.prorrogar);

module.exports = router;
