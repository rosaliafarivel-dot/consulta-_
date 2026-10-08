const asyncHandler = require('../../middleware/async-handler');
const s = require('./inventario-institucional.service');
const c = require('./cierre.service');
const a = require('./ajustes.service');
const t = require('./transferencias.service');
const acc = require('./accesos.service');
const { alcanceDe } = require('./alcance');

// El usuario SIEMPRE sale del JWT (req.usuario), nunca del cuerpo de la petición. `alcance` = almacenes que puede ver/operar.
const ok = (fn, status = 200) => asyncHandler(async (req, res) => {
  const alcance = await alcanceDe(req.usuario);
  res.status(status).json({ data: await fn(req, alcance) });
});
const uid = (req) => req.usuario.id;
const rol = (req) => req.usuario.rolCodigo;

module.exports = {
  catalogos: ok((req, al) => s.catalogos(al)),
  buscarProductos: ok((req) => s.buscarProductos(req.query.buscar)),
  lotesDeProducto: ok((req, al) => s.lotesDeProducto(req.params.id, req.query.almacen_id, al)),
  buscarProveedores: ok((req) => s.buscarProveedores(req.query.buscar)),
  crearProveedor: ok((req) => s.crearProveedor(req.body || {}), 201),
  inventario: ok((req, al) => s.inventario(req.query, al)),
  kardex: ok((req, al) => s.kardex(req.query, al)),

  siguienteNumeroIngreso: ok(() => s.siguienteNumeroIngreso()),
  crearIngreso: ok((req, al) => s.crearIngreso(uid(req), rol(req), req.body || {}, al), 201),
  listarIngresos: ok((req, al) => s.listarIngresos(req.query, al)),
  detalleIngreso: ok((req, al) => s.detalleIngreso(req.params.id, al)),

  siguienteNumeroSalida: ok(() => s.siguienteNumeroSalida()),
  crearSalida: ok((req, al) => s.crearSalida(uid(req), rol(req), req.body || {}, al), 201),
  listarSalidas: ok((req, al) => s.listarSalidas(req.query, al)),
  detalleSalida: ok((req, al) => s.detalleSalida(req.params.id, al)),

  listarCierres: ok((req, al) => c.listar(al)),
  previewCierre: ok((req, al) => c.preview(req.query, al)),
  productoPreviewCierre: ok((req, al) => c.productoPreview(req.params.id, req.query, al)),
  cerrarMes: ok((req, al) => c.cerrar(uid(req), req.body || {}, al), 201),
  detalleCierre: ok((req, al) => c.detalle(req.params.id, al)),

  anularSalida: ok((req, al) => a.anularSalida(uid(req), rol(req), req.params.id, req.body || {}, al)),
  listarAjustes: ok((req, al) => a.listarAjustes(req.query, al)),
  crearAjuste: ok((req, al) => a.crearAjuste(uid(req), rol(req), req.body || {}, al), 201),
  stockMinimo: ok((req, al) => a.actualizarStockMinimo(req.params.id, req.body || {}, al)),

  listarTransferencias: ok((req, al) => t.listar(req.query, al)),
  detalleTransferencia: ok((req, al) => t.detalle(req.params.id, al)),
  crearTransferencia: ok((req, al) => t.crear(uid(req), rol(req), req.body || {}, al), 201),
  anularTransferencia: ok((req, al) => t.anular(uid(req), rol(req), req.params.id, req.body || {}, al)),

  listarAccesos: ok(() => acc.listar()),
  guardarAccesos: ok((req) => acc.guardar(req.params.usuarioId, req.body || {})),
};
