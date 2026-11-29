const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const u = require('../../utils/inventario-institucional');
const c = require('./inventario-institucional.controller');
const reembolsos = require('./reembolsos.controller');

const router = Router();
const lectura = requireRole(...u.ROLES_LECTURA);
const escritura = requireRole(...u.ROLES_ESCRITURA);
const supervision = requireRole(...u.ROLES_SUPERVISION);
const soloAdmin = requireRole(u.ROL_ADMIN);

// Catálogos y consulta
router.get('/catalogos', authJwt, lectura, c.catalogos);
router.get('/productos', authJwt, lectura, c.buscarProductos);
router.get('/productos/:id/lotes', authJwt, lectura, c.lotesDeProducto);
router.get('/proveedores', authJwt, lectura, c.buscarProveedores);
router.post('/proveedores', authJwt, escritura, c.crearProveedor);
router.get('/inventario', authJwt, lectura, c.inventario);
router.get('/kardex', authJwt, lectura, c.kardex);

// Ingresos (rutas fijas antes que /:id)
router.get('/ingresos/siguiente-numero', authJwt, lectura, c.siguienteNumeroIngreso);
router.get('/ingresos', authJwt, lectura, c.listarIngresos);
router.post('/ingresos', authJwt, escritura, c.crearIngreso);
router.get('/ingresos/:id', authJwt, lectura, c.detalleIngreso);

// Reembolsos de compras externas de pacientes (no modifican existencias físicas).
router.get('/reembolsos', authJwt, lectura, reembolsos.listar);
router.post('/reembolsos', authJwt, escritura, reembolsos.crear);
router.get('/reembolsos/:id', authJwt, lectura, reembolsos.detalle);

// Salidas
router.get('/salidas/siguiente-numero', authJwt, escritura, c.siguienteNumeroSalida);
router.get('/salidas', authJwt, lectura, c.listarSalidas);
router.post('/salidas', authJwt, escritura, c.crearSalida);
router.get('/salidas/:id', authJwt, lectura, c.detalleSalida);
router.post('/salidas/:id/anular', authJwt, supervision, c.anularSalida);

// Bajas, ajustes y stock mínimo (solo admin / encargado)
router.get('/ajustes', authJwt, lectura, c.listarAjustes);
router.post('/ajustes', authJwt, supervision, c.crearAjuste);
router.patch('/productos/:id/stock-minimo', authJwt, supervision, c.stockMinimo);

// Transferencias entre almacenes
router.get('/transferencias', authJwt, lectura, c.listarTransferencias);
router.post('/transferencias', authJwt, escritura, c.crearTransferencia);
router.get('/transferencias/:id', authJwt, lectura, c.detalleTransferencia);
router.post('/transferencias/:id/anular', authJwt, supervision, c.anularTransferencia);

// Almacenes asignados a cada usuario (solo admin)
router.get('/accesos', authJwt, soloAdmin, c.listarAccesos);
router.put('/accesos/:usuarioId', authJwt, soloAdmin, c.guardarAccesos);

// Cierre mensual
router.get('/cierres', authJwt, lectura, c.listarCierres);
router.get('/cierres/preview', authJwt, lectura, c.previewCierre);
router.get('/cierres/productos/:id/preview', authJwt, lectura, c.productoPreviewCierre);
router.post('/cierres', authJwt, escritura, c.cerrarMes);
router.get('/cierres/:id', authJwt, lectura, c.detalleCierre);

module.exports = router;
