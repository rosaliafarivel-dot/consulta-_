const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const { listarModulos } = require('../modulos/modulos.service');
const { esSesionPrincipal } = require('../../config/servidor-principal-local');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const controller = require('./almacen-medicamentos.controller');

const router = Router();

const ROLES_OPERACION = [
  'admin',
  'encargado_inventario',
  'auxiliar_inventario',
  'supervisor_farmacia',
  'farmaceutico',
];
const operar = requireRole(...ROLES_OPERACION);

router.use(authJwt, asyncHandler(async (req, _res, next) => {
  const modulos = await listarModulos({ rolId: req.usuario.rolId, usuarioId: req.usuario.id });
  if (!req.usuario.rolId || !modulos.some(m => m.mdl_ruta === '/almacen-medicamentos')) {
    throw new ApiError(403, 'no_autorizado', 'No tiene acceso al Almacén de Medicamentos');
  }
  // Los correlativos, la valoración y el cierre pertenecen a un solo almacén.
  if (esSesionPrincipal(req) && !req.sedeOperacionId) {
    throw new ApiError(400, 'principal_seleccione_sede', 'Seleccione la sede del almacén en la barra de Servidor principal.');
  }
  next();
}));

// ── Inventario y Kardex ──────────────────────────────────────────────────────
router.get('/inventario', controller.listarInventario);
router.get('/kardex', controller.listarKardex);

// ── Catálogos ────────────────────────────────────────────────────────────────
router.get('/unidades-destino', controller.listarUnidadesDestino);
router.get('/productos', controller.listarProductos);
router.get('/productos/:id/lotes', controller.listarLotesPorProducto);
router.get('/proveedores', controller.listarProveedores);
router.post('/proveedores', operar, controller.crearProveedor);
router.get('/solicitantes', controller.listarSolicitantes);
router.post('/solicitantes', operar, controller.crearSolicitante);

// ── Ingresos ─────────────────────────────────────────────────────────────────
router.get('/ingresos/siguiente-numero', controller.siguienteNumeroIngreso);
router.get('/ingresos/:id', operar, controller.obtenerIngreso);
router.post('/ingresos', operar, controller.crearIngreso);
router.put('/ingresos/:id', operar, controller.actualizarIngreso);
router.get('/ingresos/:id/pdf', controller.ingresoPdf);

// ── Salidas ──────────────────────────────────────────────────────────────────
router.get('/salidas/siguiente-numero', operar, controller.siguienteNumeroSalida);
router.get('/salidas/:id', operar, controller.obtenerSalida);
router.post('/salidas', operar, controller.crearSalida);
router.put('/salidas/:id', operar, controller.actualizarSalida);

// ── Reembolsos Mensuales (Ingreso virtual + Egreso consolidado CPP) ──────────
router.post('/reembolsos', operar, controller.procesarReembolso);
router.get('/reembolsos/:ingresoId', controller.obtenerReembolso);

// ── Reportes y Exportables (PDF / Excel) ─────────────────────────────────────
router.get('/reportes/ingresos', controller.listarReporteIngresos);
router.get('/reportes/ingresos/:id/pdf', controller.ingresoPdf);
router.get('/reportes/ingresos/:id/excel', controller.ingresoExcel);
router.get('/reportes/salidas', controller.listarReporteSalidas);
router.get('/reportes/salidas/:id/pdf', controller.salidaPdf);
router.get('/reportes/salidas/:id/excel', controller.salidaExcel);
router.get('/reportes/inventario/pdf', controller.inventarioPdf);
router.get('/reportes/inventario/excel', controller.inventarioExcel);
router.get('/reportes/kardex/pdf', controller.kardexPdf);

// ── Cierre Mensual y Resumen Institucional (Tablas A y B) ────────────────────
router.get('/resumen-mensual', controller.obtenerResumenMensual);
router.get('/resumen-mensual/excel', controller.resumenMensualExcel);
router.post('/resumen-mensual/cerrar', operar, controller.congelarCierreMensual);

router.get('/cierres-mensuales', controller.listarCierresMensuales);
router.get('/cierres-mensuales/preview', controller.previewCierreMensual);
router.get('/cierres-mensuales/productos/:id/preview', controller.previewProductoCierre);
router.post('/cierres-mensuales', operar, controller.congelarCierreMensual);
router.get('/cierres-mensuales/:id', controller.obtenerCierreMensual);
router.get('/cierres-mensuales/:id/pdf', controller.cierreMensualPdf);
router.get('/cierres-mensuales/:id/excel', controller.cierreMensualExcel);

module.exports = router;
