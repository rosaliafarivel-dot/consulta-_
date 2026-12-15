const { Router } = require('express');
const { autenticarCotizaciones } = require('../cotizaciones/acceso-interno');
const asyncHandler = require('../../middleware/async-handler');
const servicio = require('./estado-ingresos');
const documentos = require('../trazabilidad-documental/documentos.service');
const { emitirReporte } = require('../trazabilidad-documental/reportes');
const router = Router();
router.use(autenticarCotizaciones);
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.get('/', asyncHandler(async (req, res) => res.json({ data: await servicio.listar(req.query, req.usuario) })));
router.get('/vista-previa', asyncHandler(async (req, res) => {
  const datos = await servicio.listar(req.query, req.usuario, true);
  const original = await require('./estado-ingresos-pdf').generar(datos);
  const borrador = await require('../trazabilidad-documental/documentos-pdf').marcarBorrador(original);
  require('../trazabilidad-documental/control-emision').autorizarPdf(res, 'BORRADOR');
  res.type('application/pdf').send(borrador);
}));
router.get('/imprimir', asyncHandler(async (req, res) => {
  const datos = await servicio.listar(req.query, req.usuario, true);
  documentos.enviar(res, await emitirReporte({
    tipo: 'ESTADO_INGRESOS', titulo: 'Estado de ingresos por cotizaciones', datos, usuario: req.usuario,
    nombre: 'estado-ingresos.pdf', gestion: datos.filtros.gestion,
    renderizar: require('./estado-ingresos-pdf').generar,
  }));
}));
module.exports = router;
