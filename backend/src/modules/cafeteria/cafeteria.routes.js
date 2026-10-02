const { Router } = require('express');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const ApiError = require('../../utils/api-error');
const u = require('../../utils/cafeteria');
const c = require('./cafeteria.controller');

const router = Router();
const venta = requireRole(...u.ROLES_VENTA);
const cocina = requireRole(...u.ROLES_COCINA);
const ambos = requireRole(...u.ROLES_VENTA_O_COCINA);
const gestion = requireRole(...u.ROLES_GESTION);

// El cajero solo puede CANCELAR un pedido; avanzar el estado (preparar/entregar) es de cocina.
function estadoSegunRol(req, res, next) {
  if (req.usuario.rolCodigo === u.ROL_CAJERO && req.body?.estado !== 'cancelado') {
    return next(new ApiError(403, 'no_autorizado', 'El cajero solo puede cancelar pedidos'));
  }
  return next();
}

// Catálogo
router.get('/categorias', authJwt, ambos, c.listarCategorias);
router.post('/categorias', authJwt, gestion, c.crearCategoria);
router.put('/categorias/:id', authJwt, gestion, c.actualizarCategoria);
router.get('/articulos', authJwt, ambos, c.listarArticulos);
router.post('/articulos', authJwt, gestion, c.crearArticulo);
router.put('/articulos/:id', authJwt, gestion, c.actualizarArticulo);
router.post('/articulos/:id/stock', authJwt, requireRole(u.ROL_ADMIN, u.ROL_COCINA), c.ajustarStock);
router.get('/articulos/:id/movimientos', authJwt, requireRole(u.ROL_ADMIN, u.ROL_COCINA), c.listarMovimientos);

// Clientes
router.get('/clientes', authJwt, venta, c.buscarClientes);
router.post('/clientes', authJwt, venta, c.crearCliente);

// Caja
router.get('/caja/turno-activo', authJwt, venta, c.turnoActivo);
router.get('/caja/resumen', authJwt, venta, c.resumenTurnoActivo);
router.get('/caja/historial', authJwt, venta, c.historialCajas);
router.post('/caja/abrir', authJwt, venta, c.abrirCaja);
router.post('/caja/:id/cerrar', authJwt, venta, c.cerrarCaja);

// Promociones
router.get('/promociones', authJwt, gestion, c.listarPromociones);
router.post('/promociones', authJwt, gestion, c.crearPromocion);
router.patch('/promociones/:id', authJwt, gestion, c.actualizarPromocion);
router.post('/promociones/aplicables', authJwt, venta, c.promocionesAplicables);

// Ventas
router.post('/ventas', authJwt, venta, c.crearVenta);
router.get('/ventas/pendientes', authJwt, ambos, c.listarPendientes);
router.patch('/ventas/:id/estado', authJwt, ambos, estadoSegunRol, c.cambiarEstadoVenta);

// Reportes
router.get('/reportes/ventas', authJwt, gestion, c.reporteVentas);
router.get('/reportes/stock-bajo', authJwt, requireRole(u.ROL_ADMIN, u.ROL_COCINA), c.articulosStockBajo);

// Notificaciones
router.get('/notificaciones', authJwt, ambos, c.listarNotificaciones);
router.get('/notificaciones/contador', authJwt, ambos, c.contarNotificaciones);
router.post('/notificaciones/leidas', authJwt, ambos, c.marcarNotificacionesLeidas);
router.post('/notificaciones/:id/leida', authJwt, ambos, c.marcarNotificacionLeida);

module.exports = router;
