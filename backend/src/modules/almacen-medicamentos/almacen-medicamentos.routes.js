const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./almacen-medicamentos.controller');

const router = Router();

const ROLES_OPERACION = [
  'admin',
  'encargado_inventario',
  'auxiliar_inventario',
  'supervisor_farmacia',
  'farmaceutico',
];

// ── Inventario y Kardex ──────────────────────────────────────────────────────
router.get('/inventario', authJwt, controller.listarInventario);
router.get('/kardex', authJwt, controller.listarKardex);

// ── Catálogos ────────────────────────────────────────────────────────────────
router.get('/unidades-destino', authJwt, controller.listarUnidadesDestino);
router.get('/productos', authJwt, controller.listarProductos);
router.get('/productos/:id/lotes', authJwt, controller.listarLotesPorProducto);
router.get('/proveedores', authJwt, controller.listarProveedores);
router.post('/proveedores', authJwt, requireRole(...ROLES_OPERACION), controller.crearProveedor);
router.get('/solicitantes', authJwt, controller.listarSolicitantes);
router.post('/solicitantes', authJwt, requireRole(...ROLES_OPERACION), controller.crearSolicitante);

// ── Ingresos ─────────────────────────────────────────────────────────────────
router.get('/ingresos/siguiente-numero', authJwt, controller.siguienteNumeroIngreso);
router.get('/ingresos/:id', authJwt, requireRole(...ROLES_OPERACION), controller.obtenerIngreso);
router.post('/ingresos', authJwt, requireRole(...ROLES_OPERACION), controller.crearIngreso);
router.put('/ingresos/:id', authJwt, requireRole(...ROLES_OPERACION), controller.actualizarIngreso);
router.get('/ingresos/:id/pdf', authJwt, controller.ingresoPdf);

// ── Salidas ──────────────────────────────────────────────────────────────────
router.get('/salidas/siguiente-numero', authJwt, requireRole(...ROLES_OPERACION), controller.siguienteNumeroSalida);
router.get('/salidas/:id', authJwt, requireRole(...ROLES_OPERACION), controller.obtenerSalida);
router.post('/salidas', authJwt, requireRole(...ROLES_OPERACION), controller.crearSalida);
router.put('/salidas/:id', authJwt, requireRole(...ROLES_OPERACION), controller.actualizarSalida);

// ── Reembolsos Mensuales (Ingreso virtual + Egreso consolidado CPP) ──────────
router.post('/reembolsos', authJwt, requireRole(...ROLES_OPERACION), controller.procesarReembolso);
router.get('/reembolsos/:ingresoId', authJwt, controller.obtenerReembolso);

// ── Reportes y Exportables (PDF / Excel) ─────────────────────────────────────
router.get('/reportes/ingresos', authJwt, controller.listarReporteIngresos);
router.get('/reportes/ingresos/:id/pdf', authJwt, controller.ingresoPdf);
router.get('/reportes/ingresos/:id/excel', authJwt, controller.ingresoExcel);
router.get('/reportes/salidas', authJwt, controller.listarReporteSalidas);
router.get('/reportes/salidas/:id/pdf', authJwt, controller.salidaPdf);
router.get('/reportes/salidas/:id/excel', authJwt, controller.salidaExcel);
router.get('/reportes/inventario/pdf', authJwt, controller.inventarioPdf);
router.get('/reportes/inventario/excel', authJwt, controller.inventarioExcel);
router.get('/reportes/kardex/pdf', authJwt, controller.kardexPdf);

// ── Cierre Mensual y Resumen Institucional (Tablas A y B) ────────────────────
router.get('/resumen-mensual', authJwt, controller.obtenerResumenMensual);
router.get('/resumen-mensual/excel', authJwt, controller.resumenMensualExcel);
router.post('/resumen-mensual/cerrar', authJwt, requireRole(...ROLES_OPERACION), controller.congelarCierreMensual);

router.get('/cierres-mensuales', authJwt, controller.listarCierresMensuales);
router.get('/cierres-mensuales/preview', authJwt, controller.previewCierreMensual);
router.get('/cierres-mensuales/productos/:id/preview', authJwt, controller.previewProductoCierre);
router.post('/cierres-mensuales', authJwt, requireRole(...ROLES_OPERACION), controller.congelarCierreMensual);
router.get('/cierres-mensuales/:id', authJwt, controller.obtenerCierreMensual);
router.get('/cierres-mensuales/:id/pdf', authJwt, controller.cierreMensualPdf);
router.get('/cierres-mensuales/:id/excel', authJwt, controller.cierreMensualExcel);

module.exports = router;
