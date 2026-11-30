const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const { recibirFoto } = require('../personas/personas-foto.controller');
const controller = require('./usuarios.controller');

const router = Router();
const admin = [authJwt, requireRole('admin')];

// El listado lo consumen también otros módulos (médicos, enfermería) para vincular usuarios.
router.get('/', authJwt, controller.listar);
router.post('/', ...admin, controller.crear);

// Lo propio de quien inició sesión. Va antes de /:id, si no `yo` se leería como un id.
router.get('/yo', authJwt, controller.miPerfil);
router.put('/yo', authJwt, controller.actualizarMiPerfil);
router.put('/yo/contrasena', authJwt, controller.cambiarMiContrasena);
router.get('/yo/accesos', authJwt, controller.misAccesos);
router.put('/yo/foto', authJwt, recibirFoto, controller.guardarFotoPropia);
router.delete('/yo/foto', authJwt, controller.eliminarFotoPropia);

router.get('/:id', ...admin, controller.obtener);
router.put('/:id', ...admin, controller.actualizar);

router.get('/:id/zonas', ...admin, controller.obtenerZonas);
router.put('/:id/zonas', ...admin, controller.asignarZonas);

router.get('/:id/permisos', ...admin, controller.obtenerPermisos);
router.put('/:id/permisos', ...admin, controller.guardarPermisos);

// Cualquier usuario autenticado puede ver las fotos (se muestran en listas y en la barra superior).
router.get('/:id/foto', authJwt, controller.obtenerFoto);
router.put('/:id/foto', ...admin, recibirFoto, controller.guardarFoto);
router.delete('/:id/foto', ...admin, controller.eliminarFoto);

module.exports = router;
