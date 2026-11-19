const { Router } = require('express');
const { z } = require('zod');
const { authJwt } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const servicio = require('./kardex');
const router = Router();
router.use(authJwt);
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.get('/empresas', asyncHandler(async (req, res) => {
  const r = z.object({ q: z.string().trim().min(2).max(120) }).strict().safeParse(req.query);
  if (!r.success) throw new ApiError(400, 'busqueda_invalida', 'Escriba al menos dos caracteres para buscar una empresa.');
  res.json({ data: await require('./gestion.service').empresas(r.data.q, req.usuario) });
}));
router.get('/', asyncHandler(async (req, res) => res.json({ data: await servicio.listar(req.query, req.usuario) })));
router.get('/imprimir', asyncHandler(async (req, res) => {
  const datos = await servicio.listar(req.query, req.usuario, true);
  const contenido = await require('./kardex-pdf').generar(datos);
  res.set('Content-Disposition', `inline; filename="kardex-${datos.empresa.id}-${datos.empresa.gestion}.pdf"`);
  res.type('application/pdf').send(contenido);
}));
module.exports = router;
