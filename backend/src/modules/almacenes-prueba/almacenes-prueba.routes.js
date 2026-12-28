const { Router } = require('express');
const multer = require('multer');
const { authJwt } = require('../../middleware/auth-jwt');
const { conSolicitud, solicitudActual } = require('../../middleware/contexto-solicitud');
const asyncHandler = require('../../middleware/async-handler');
const { invalido, hoyTexto } = require('./comun');
const { cargarAcceso, exigir } = require('./acceso');
const inventario = require('./inventario.service');
const solicitudes = require('./solicitudes.service');
const vencidos = require('./vencidos.service');
const importacion = require('./importacion.service');
const reportes = require('./reportes.service');
const administracion = require('./administracion.service');
const formato = require('./formato-solicitud');

const router = Router();
router.use(authJwt, cargarAcceso);

const subida = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } }).single('archivo');
/** Archivo opcional «archivo». Multer pierde el contexto de la solicitud: se restablece para el filtro de sede. */
const conArchivo = (req, res, next) => {
  const solicitud = solicitudActual() ?? req;
  subida(req, res, (err) => conSolicitud(solicitud, () => {
    if (err) return next(invalido(err.code === 'LIMIT_FILE_SIZE' ? 'El archivo supera los 10 MB.' : 'No se pudo recibir el archivo.'));
    return next();
  }));
};

const responder = (fn, estado = 200) => asyncHandler(async (req, res) => { res.status(estado).json({ data: (await fn(req)) ?? { ok: true } }); });
const enviar = (res, contenido, nombre, mime) => {
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(nombre)}`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(contenido);
};
const gestion = (req) => req.query.gestion;
const quien = (req) => req.alp.usuario;
const pedidoDe = (req) => {
  if (!req.file && typeof req.body?.pedido !== 'string') return req.body?.pedido;
  try { return req.body?.pedido ? JSON.parse(req.body.pedido) : undefined; } catch { throw invalido('El pedido no es válido.'); }
};

const verInventario = exigir('verInventario');
const operar = exigir('operar');
const admin = exigir('admin', 'Solo el administrador puede hacer esto.');
const verSolicitudes = exigir('verSolicitudes');

router.get('/contexto', responder((req) => administracion.contexto(gestion(req), req.alp)));
router.get('/inicio', verInventario, responder((req) => inventario.inicio(gestion(req))));

// ── Inventario ───────────────────────────────────────────────────
router.get('/productos', verInventario, responder((req) => inventario.listarProductos(gestion(req), req.query)));
router.post('/productos', operar, responder((req) => inventario.crearProducto(gestion(req), req.body, quien(req)), 201));
router.put('/productos/:id', operar, responder((req) => inventario.editarProducto(gestion(req), req.params.id, req.body, quien(req))));
router.delete('/productos/:id', operar, responder((req) => inventario.eliminarProducto(gestion(req), req.params.id, quien(req))));
router.put('/productos/:id/stock-minimo', admin, responder((req) => inventario.guardarStockMinimo(gestion(req), req.params.id, req.body?.stock_minimo, quien(req))));
router.get('/lotes', verInventario, responder((req) => inventario.listarLotes(req.query)));
router.get('/entregas', verInventario, responder((req) => inventario.listarEntregas(req.query)));
router.get('/movimientos', verInventario, responder((req) => inventario.listarMovimientos(gestion(req), req.query)));
router.post('/movimientos', operar, responder((req) => inventario.registrarMovimiento(gestion(req), req.body, quien(req)), 201));
router.get('/kardex', verInventario, responder((req) => inventario.kardexProducto(gestion(req), req.query)));
router.get('/kardex/general', verInventario, responder((req) => inventario.kardexGeneral(gestion(req))));

// ── Gestiones ────────────────────────────────────────────────────
router.get('/gestiones', verInventario, responder(() => inventario.listarGestiones()));
router.post('/gestiones', admin, responder((req) => inventario.iniciarGestion(req.body?.anio, quien(req)), 201));
router.post('/gestiones/siguiente', admin, responder((req) => inventario.abrirSiguiente(quien(req)), 201));
router.post('/gestiones/:anio/cerrar', admin, responder((req) => inventario.cerrarGestion(req.params.anio, quien(req))));

// ── Solicitudes ──────────────────────────────────────────────────
router.get('/solicitudes', verSolicitudes, responder((req) => solicitudes.listar(req.alp)));
router.get('/solicitudes/catalogo', verSolicitudes, responder(() => solicitudes.catalogo()));
router.get('/solicitudes/formato', verSolicitudes, (_req, res) => res.download(formato.PLANTILLA, 'NOTA DE SOLICITUD DE MATERIAL.xlsx'));
router.post('/solicitudes', verSolicitudes, conArchivo, responder((req) => solicitudes.crear(gestion(req), pedidoDe(req), req.file?.buffer, req.alp), 201));
router.get('/solicitudes/:id', verSolicitudes, responder((req) => solicitudes.obtener(req.params.id, req.alp)));
router.get('/solicitudes/:id/archivo', verSolicitudes, asyncHandler(async (req, res) => {
  const a = await solicitudes.archivo(req.params.id, req.alp);
  enviar(res, a.contenido, a.nombre, /\.xls$/i.test(a.nombre) ? 'application/vnd.ms-excel' : formato.MIME_XLSX);
}));
router.post('/solicitudes/:id/:accion', verSolicitudes, conArchivo, responder((req) =>
  solicitudes.ejecutar(req.params.id, req.params.accion, { observacion: req.body?.observacion, pedido: pedidoDe(req) }, req.file?.buffer, req.alp)));

// ── Vencidos ─────────────────────────────────────────────────────
router.get('/vencidos', exigir('verVencidos'), responder(() => vencidos.listar()));
router.post('/vencidos/:loteId/disposicion', exigir('disponer'), responder((req) => vencidos.disponer(req.params.loteId, req.body, quien(req)), 201));
router.post('/disposiciones/:id/cumplir', exigir('cumplir'), responder((req) => vencidos.cumplir(req.params.id, req.body, quien(req))));

// ── Importación ──────────────────────────────────────────────────
const importar = exigir('importar', 'Su cuenta no tiene permiso para importar productos.');
const archivoObligatorio = (req, _res, next) => next(req.file ? undefined : invalido('Selecciona el archivo Excel del catálogo de productos.'));
router.get('/importar/formato', importar, asyncHandler(async (_req, res) => enviar(res, await importacion.plantilla(), 'formato_importacion_productos.xlsx', formato.MIME_XLSX)));
router.post('/importar/previsualizar', importar, conArchivo, archivoObligatorio, responder((req) => importacion.previsualizar(req.file.buffer)));
router.post('/importar/aplicar', importar, conArchivo, archivoObligatorio, responder((req) => importacion.aplicar(gestion(req), req.file.buffer, quien(req)), 201));

// ── Reportes ─────────────────────────────────────────────────────
router.get('/reportes', verInventario, responder((req) => reportes.generar(gestion(req), req.query)));
router.get('/reportes/:formato(excel|pdf)', verInventario, asyncHandler(async (req, res) => {
  const reporte = await reportes.generar(gestion(req), req.query);
  const nombre = `${reporte.tipo}_${hoyTexto()}`;
  if (req.params.formato === 'pdf') enviar(res, reportes.aPdf(reporte), `${nombre}.pdf`, 'application/pdf');
  else enviar(res, await reportes.aExcel(reporte), `${nombre}.xlsx`, formato.MIME_XLSX);
}));

// ── Administración ───────────────────────────────────────────────
router.get('/funciones', admin, responder(() => administracion.listarFunciones()));
router.put('/funciones/:usuarioId', admin, responder((req) => administracion.asignarFuncion(req.params.usuarioId, req.body, quien(req))));
router.get('/auditoria', admin, responder((req) => administracion.listarAuditoria(req.query)));

module.exports = router;
