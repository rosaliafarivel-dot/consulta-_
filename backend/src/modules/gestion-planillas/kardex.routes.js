const { Router } = require('express');
const { z } = require('zod/v4');
const { autenticarCotizaciones } = require('../cotizaciones/acceso-interno');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const servicio = require('./kardex');
const documentos = require('../trazabilidad-documental/documentos.service');
const { emitirReporte } = require('../trazabilidad-documental/reportes');
const router = Router();
router.use(autenticarCotizaciones);
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.get('/empresas', asyncHandler(async (req, res) => {
  const r = z.object({ q: z.string().trim().min(2).max(120) }).strict().safeParse(req.query);
  if (!r.success) throw new ApiError(400, 'busqueda_invalida', 'Escriba al menos dos caracteres para buscar una empresa.');
  res.json({ data: await require('./gestion.service').empresas(r.data.q, req.usuario) });
}));
router.get('/', asyncHandler(async (req, res) => res.json({ data: await servicio.listar(req.query, req.usuario) })));
router.get('/imprimir', asyncHandler(async (req, res) => {
  const datos = await servicio.listar(req.query, req.usuario, true);
  documentos.enviar(res, await emitirReporte({
    tipo: 'KARDEX_COTIZACIONES', titulo: 'Kárdex de Cotizaciones', datos, usuario: req.usuario,
    nombre: `kardex-${datos.empresa.id}-${datos.empresa.gestion}.pdf`,
    empresaId: datos.empresa.id, gestion: datos.empresa.gestion, renderizar: require('./kardex-pdf').generar,
  }));
}));
module.exports = router;
