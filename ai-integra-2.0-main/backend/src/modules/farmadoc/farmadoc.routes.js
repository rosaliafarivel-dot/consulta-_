const { Router } = require('express');
const asyncHandler = require('../../middleware/async-handler');
const { authJwt } = require('../../middleware/auth-jwt');
const { cargarContexto } = require('./farmadoc.permisos');
const organizacionRoutes = require('./organizacion.routes');
const catalogoRoutes = require('./catalogo.routes');
const movimientosRoutes = require('./movimientos.routes');
const reportesRoutes = require('./reportes.routes');
const notificacionesRoutes = require('./notificaciones.routes');

const router = Router();

// Todo Farmadoc exige sesión; después se resuelven permisos por acción y sucursal.
router.use(authJwt, cargarContexto);

// Permisos y sucursal del usuario actual (para armar el menú y habilitar acciones en la UI).
router.get('/permisos/mis', asyncHandler(async (req, res) => {
  const { rolCodigo, permisos, sucursalId, debeCambiarPassword, verTodos } = req.farmadoc;
  res.json({ data: { rol: rolCodigo, permisos, sucursal_id: sucursalId, debe_cambiar_password: debeCambiarPassword, ver_todos: verTodos } });
}));

router.use('/movimientos', movimientosRoutes);
router.use('/reportes', reportesRoutes);
router.use('/notificaciones', notificacionesRoutes);
router.use('/', organizacionRoutes);
router.use('/', catalogoRoutes);

module.exports = router;
