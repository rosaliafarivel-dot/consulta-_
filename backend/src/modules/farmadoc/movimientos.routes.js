const { Router } = require('express');
const { requierePermiso } = require('./farmadoc.permisos');
const c = require('./movimientos.controller');

// Permisos de Farmadoc: ver = consultar; crear = cargar/enviar; editar = validar/rechazar;
// eliminar = "ver todas las sucursales" y los borradores ajenos.
// Las rutas fijas van antes de /:id.
const router = Router();

router.get('/carga', requierePermiso('movimientos', 'ver'), c.carga);
router.put('/carga', requierePermiso('movimientos', 'crear'), c.guardar);
router.get('/pendientes', requierePermiso('movimientos', 'editar'), c.pendientes);
router.get('/historial', requierePermiso('movimientos', 'ver'), c.historial);
router.get('/:id', requierePermiso('movimientos', 'ver'), c.detalle);
router.post('/:id/validar', requierePermiso('movimientos', 'editar'), c.validar);
router.post('/:id/rechazar', requierePermiso('movimientos', 'editar'), c.rechazar);

module.exports = router;
