const { Router } = require('express');
const { requierePermiso } = require('./farmadoc.permisos');
const c = require('./organizacion.controller');
const roles = require('./roles.controller');

// Se monta en /api/farmadoc (authJwt y el contexto de permisos ya se aplicaron).
// La baja/alta usa el permiso 'editar', igual que en Farmadoc.
const router = Router();

// Mapa de inicio: sin permiso de Organización (sólo sesión).
router.get('/mapa', c.mapa);
router.get('/mapa/sucursales/:id/stock', c.stockSucursal);

router.get('/departamentos', requierePermiso('organizacion', 'ver'), c.listarDepartamentos);
router.post('/departamentos', requierePermiso('organizacion', 'crear'), c.crearDepartamento);
router.put('/departamentos/:id', requierePermiso('organizacion', 'editar'), c.editarDepartamento);
router.patch('/departamentos/:id/estado', requierePermiso('organizacion', 'editar'), c.cambiarEstadoDepartamento);

router.get('/sucursales', requierePermiso('organizacion', 'ver'), c.listarSucursales);
router.post('/sucursales', requierePermiso('organizacion', 'crear'), c.crearSucursal);
router.put('/sucursales/:id', requierePermiso('organizacion', 'editar'), c.editarSucursal);
router.patch('/sucursales/:id/estado', requierePermiso('organizacion', 'editar'), c.cambiarEstadoSucursal);

// Matriz de permisos por rol (antes roles.php). Requiere editar sobre 'organizacion'.
router.get('/roles', requierePermiso('organizacion', 'ver'), roles.listar);
router.put('/roles/:rolId/permisos', requierePermiso('organizacion', 'editar'), roles.guardar);

module.exports = router;
