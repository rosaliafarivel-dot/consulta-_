const { Router } = require('express');
const { authJwt } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const servicio = require('./estado-ingresos');
const router = Router();
router.use(authJwt);
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.get('/', asyncHandler(async (req, res) => res.json({ data: await servicio.listar(req.query, req.usuario) })));
router.get('/imprimir', asyncHandler(async (req, res) => {
  const datos = await servicio.listar(req.query, req.usuario, true);
  const contenido = await require('./estado-ingresos-pdf').generar(datos);
  res.set('Content-Disposition', 'inline; filename="estado-ingresos.pdf"');
  res.type('application/pdf').send(contenido);
}));
module.exports = router;
