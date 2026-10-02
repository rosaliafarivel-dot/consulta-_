const asyncHandler = require('../../middleware/async-handler');
const service = require('./cafeteria.service');

// El usuario SIEMPRE sale del JWT (req.usuario), nunca del cuerpo de la petición.
const uid = (req) => req.usuario.id;
const ok = (fn, status = 200) => asyncHandler(async (req, res) => {
  res.status(status).json({ data: await fn(req) });
});

module.exports = {
  // Catálogo
  listarCategorias: ok((req) => service.listarCategorias({ incluirInactivas: req.query.inactivas === '1' })),
  crearCategoria: ok((req) => service.crearCategoria(uid(req), req.body || {}), 201),
  actualizarCategoria: ok((req) => service.actualizarCategoria(req.params.id, req.body || {})),
  listarArticulos: ok((req) => service.listarArticulos({ incluirInactivos: req.query.inactivos === '1' })),
  crearArticulo: ok((req) => service.crearArticulo(uid(req), req.body || {}), 201),
  actualizarArticulo: ok((req) => service.actualizarArticulo(req.params.id, req.body || {})),
  ajustarStock: ok((req) => service.ajustarStock(uid(req), req.params.id, req.body || {})),
  listarMovimientos: ok((req) => service.listarMovimientos(req.params.id)),

  // Clientes
  buscarClientes: ok((req) => service.buscarClientes(req.query.q)),
  crearCliente: ok((req) => service.crearCliente(uid(req), req.body || {}), 201),

  // Caja
  turnoActivo: ok((req) => service.turnoActivo(uid(req))),
  abrirCaja: ok((req) => service.abrirCaja(uid(req), req.body || {}), 201),
  resumenTurnoActivo: ok((req) => service.resumenTurnoActivo(uid(req))),
  cerrarCaja: ok((req) => service.cerrarCaja(uid(req), req.params.id, req.body || {})),
  historialCajas: ok((req) => service.historialCajas(uid(req), req.usuario.rolCodigo === 'admin')),

  // Promociones
  listarPromociones: ok(() => service.listarPromociones()),
  crearPromocion: ok((req) => service.crearPromocion(uid(req), req.body || {}), 201),
  actualizarPromocion: ok((req) => service.actualizarPromocion(req.params.id, req.body || {})),
  promocionesAplicables: ok((req) => service.promocionesAplicables(req.body || {})),

  // Ventas
  crearVenta: ok((req) => service.crearVenta(uid(req), req.body || {}), 201),
  cambiarEstadoVenta: ok((req) => service.cambiarEstadoVenta(uid(req), req.params.id, req.body || {})),
  listarPendientes: ok(() => service.listarPendientes()),

  // Reportes
  reporteVentas: ok((req) => service.reporteVentas({ desde: req.query.desde, hasta: req.query.hasta })),
  articulosStockBajo: ok(() => service.articulosStockBajo()),

  // Notificaciones
  listarNotificaciones: ok((req) => service.listarNotificaciones(req.usuario.rolCodigo, { soloNoLeidas: req.query.todas !== '1' })),
  contarNotificaciones: ok((req) => service.contarNotificaciones(req.usuario.rolCodigo)),
  marcarNotificacionLeida: ok((req) => service.marcarNotificacionLeida(req.usuario.rolCodigo, req.params.id)),
  marcarNotificacionesLeidas: ok((req) => service.marcarNotificacionesLeidas(req.usuario.rolCodigo)),
};
