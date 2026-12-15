const { Router } = require('express');
const { autenticarCotizaciones } = require('../cotizaciones/acceso-interno');
const asyncHandler = require('../../middleware/async-handler');
const servicio = require('./matriz-general');
const documentos = require('../trazabilidad-documental/documentos.service');
const { emitirReporte } = require('../trazabilidad-documental/reportes');
const router = Router();
router.use(autenticarCotizaciones);
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.get('/', asyncHandler(async (req, res) => res.json({ data: await servicio.listar(req.query, req.usuario) })));
router.get('/imprimir', asyncHandler(async (req, res) => {
  const datos = await servicio.listar(req.query, req.usuario, true);
  documentos.enviar(res, await emitirReporte({
    tipo: 'MATRIZ_APORTES', titulo: 'Matriz de control de aportes', datos, usuario: req.usuario,
    nombre: `matriz-${datos.filtros.gestion}.pdf`, gestion: datos.filtros.gestion,
    renderizar: require('./matriz-general-pdf').generar,
  }), 'attachment');
}));
router.get('/empresas/:id', asyncHandler(async (req, res) => res.json({ data: await servicio.obtenerDetalle(req.params.id, req.query, req.usuario) })));
module.exports = router;
