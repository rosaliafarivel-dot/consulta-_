const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./almacen-medicamentos.service');
const reportes = require('./almacen-medicamentos.reportes');

function resolverPeriodoQuery(query = {}) {
  if (query.mes && query.anio) {
    const mes = Number(query.mes);
    const anio = Number(query.anio);
    if (mes >= 1 && mes <= 12 && anio >= 2000 && anio <= 2100) {
      return `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}`;
    }
  }
  if (query.periodo) return String(query.periodo).trim().slice(0, 7);
  const ahora = new Date();
  return `${ahora.getUTCFullYear()}-${String(ahora.getUTCMonth() + 1).padStart(2, '0')}`;
}

function enviarPdf(res, buffer, filename) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
}

function enviarExcel(res, buffer, filename) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(buffer);
}

// ── Inventario y Kardex ──────────────────────────────────────────────────────

const listarInventario = asyncHandler(async (req, res) => {
  const data = await service.listarInventario(req.query);
  res.json({ data });
});

const listarKardex = asyncHandler(async (req, res) => {
  const data = await service.listarKardex(req.query);
  res.json({ data });
});

// ── Catálogos ────────────────────────────────────────────────────────────────

const listarUnidadesDestino = asyncHandler(async (req, res) => {
  const data = await service.listarUnidadesDestino();
  res.json({ data });
});

const listarProductos = asyncHandler(async (req, res) => {
  const data = await service.listarProductos(req.query);
  res.json({ data });
});

const listarLotesPorProducto = asyncHandler(async (req, res) => {
  const data = await service.listarLotesPorProducto(req.params.id);
  res.json({ data });
});

const listarProveedores = asyncHandler(async (req, res) => {
  const data = await service.listarProveedores();
  res.json({ data });
});

const crearProveedor = asyncHandler(async (req, res) => {
  const data = await service.crearProveedor(req.body || {});
  res.status(201).json({ data });
});

const listarSolicitantes = asyncHandler(async (req, res) => {
  const data = await service.listarSolicitantes();
  res.json({ data });
});

const crearSolicitante = asyncHandler(async (req, res) => {
  const data = await service.crearSolicitante(req.body || {}, req.usuario?.establecimientoId || null);
  res.status(201).json({ data });
});

// ── Ingresos ─────────────────────────────────────────────────────────────────

const siguienteNumeroIngreso = asyncHandler(async (req, res) => {
  const data = await service.siguienteNumeroIngreso(req.query.fecha, req.query.tipo);
  res.json({ data });
});

const obtenerIngreso = asyncHandler(async (req, res) => {
  const data = await service.obtenerIngreso(req.params.id);
  res.json({ data });
});

const crearIngreso = asyncHandler(async (req, res) => {
  const data = await service.crearIngreso(req.body || {}, req.usuario);
  res.status(201).json({ data });
});

const actualizarIngreso = asyncHandler(async (req, res) => {
  const data = await service.actualizarIngreso(req.params.id, req.body || {}, req.usuario);
  res.json({ data });
});

const ingresoPdf = asyncHandler(async (req, res) => {
  const ingreso = await service.obtenerIngreso(req.params.id);
  const buffer = await reportes.generarPdfNotaIngreso(ingreso);
  const nombre = `nota-ingreso-${String(ingreso.numeroNota).replace(/[^a-zA-Z0-9-]/g, '')}.pdf`;
  enviarPdf(res, buffer, nombre);
});

const ingresoExcel = asyncHandler(async (req, res) => {
  const ingreso = await service.obtenerIngreso(req.params.id);
  const buffer = await reportes.generarExcelNotaIngreso(ingreso);
  const nombre = `nota-ingreso-${String(ingreso.numeroNota).replace(/[^a-zA-Z0-9-]/g, '')}.xlsx`;
  enviarExcel(res, buffer, nombre);
});

// ── Salidas ──────────────────────────────────────────────────────────────────

const siguienteNumeroSalida = asyncHandler(async (req, res) => {
  const data = await service.siguienteNumeroSalida(req.query.fecha);
  res.json({ data });
});

const obtenerSalida = asyncHandler(async (req, res) => {
  const data = await service.obtenerSalida(req.params.id);
  res.json({ data });
});

const crearSalida = asyncHandler(async (req, res) => {
  const data = await service.crearSalida(req.body || {}, req.usuario);
  res.status(201).json({ data });
});

const actualizarSalida = asyncHandler(async (req, res) => {
  const data = await service.actualizarSalida(req.params.id, req.body || {}, req.usuario);
  res.json({ data });
});

const salidaPdf = asyncHandler(async (req, res) => {
  const salida = await service.obtenerSalida(req.params.id);
  const buffer = await reportes.generarPdfNotaSalida(salida);
  enviarPdf(res, buffer, `nota-salida-${salida.numeroSalida}.pdf`);
});

const salidaExcel = asyncHandler(async (req, res) => {
  const salida = await service.obtenerSalida(req.params.id);
  const buffer = await reportes.generarExcelNotaSalida(salida);
  enviarExcel(res, buffer, `nota-salida-${salida.numeroSalida}.xlsx`);
});

// ── Reembolsos ───────────────────────────────────────────────────────────────

const procesarReembolso = asyncHandler(async (req, res) => {
  const data = await service.procesarReembolso(req.body || {}, req.usuario);
  res.status(201).json({ data });
});

const obtenerReembolso = asyncHandler(async (req, res) => {
  const data = await service.obtenerReembolso(req.params.ingresoId);
  res.json({ data });
});

// ── Reportes ─────────────────────────────────────────────────────────────────

const listarReporteIngresos = asyncHandler(async (req, res) => {
  const data = await service.listarReporteIngresos(req.query.buscar);
  res.json({ data });
});

const listarReporteSalidas = asyncHandler(async (req, res) => {
  const data = await service.listarReporteSalidas(req.query.buscar);
  res.json({ data });
});

const inventarioPdf = asyncHandler(async (req, res) => {
  const items = await service.listarInventario(req.query);
  const buffer = await reportes.generarPdfInventario(items);
  enviarPdf(res, buffer, 'inventario-almacen-medicamentos.pdf');
});

const inventarioExcel = asyncHandler(async (req, res) => {
  const items = await service.listarInventario(req.query);
  const buffer = await reportes.generarExcelInventario(items);
  enviarExcel(res, buffer, 'inventario-almacen-medicamentos.xlsx');
});

const kardexPdf = asyncHandler(async (req, res) => {
  const movimientos = await service.listarKardex(req.query, { completo: true });
  const buffer = await reportes.generarPdfKardex(movimientos);
  enviarPdf(res, buffer, 'kardex-almacen-medicamentos.pdf');
});

// ── Resumen y Cierre Mensual ─────────────────────────────────────────────────

const obtenerResumenMensual = asyncHandler(async (req, res) => {
  const periodo = resolverPeriodoQuery(req.query);
  const almacen = req.query.almacen || 'REGIONAL LA PAZ';
  const data = await service.obtenerResumenMensual(periodo, almacen);
  res.json({ data });
});

const resumenMensualExcel = asyncHandler(async (req, res) => {
  const periodo = resolverPeriodoQuery(req.query);
  const almacen = req.query.almacen || 'REGIONAL LA PAZ';
  const resumen = await service.obtenerResumenMensual(periodo, almacen);
  const buffer = await reportes.generarExcelResumenMensual(resumen);
  enviarExcel(res, buffer, `balance-mensual-${periodo}.xlsx`);
});

const listarCierresMensuales = asyncHandler(async (req, res) => {
  const data = await service.listarCierresMensuales();
  res.json({ data });
});

const previewCierreMensual = asyncHandler(async (req, res) => {
  const periodo = resolverPeriodoQuery(req.query);
  const almacen = req.query.almacen || 'REGIONAL LA PAZ';
  const data = await service.previewCierreMensual(periodo, almacen);
  res.json({ data });
});

const previewProductoCierre = asyncHandler(async (req, res) => {
  const periodo = resolverPeriodoQuery(req.query);
  const data = await service.previewProductoCierre(req.params.id, periodo);
  res.json({ data });
});

const congelarCierreMensual = asyncHandler(async (req, res) => {
  const periodo = req.body?.periodo || resolverPeriodoQuery(req.body || req.query);
  if (!periodo) throw new ApiError(400, 'periodo_requerido', 'Debe indicar el periodo (YYYY-MM)');
  const data = await service.congelarCierreMensual(
    { periodo, almacen: req.body?.almacen, observacion: req.body?.observacion },
    req.usuario,
  );
  res.status(201).json({ data });
});

const obtenerCierreMensual = asyncHandler(async (req, res) => {
  const data = await service.obtenerCierreMensual(req.params.id);
  res.json({ data });
});

const cierreMensualPdf = asyncHandler(async (req, res) => {
  const cierre = await service.obtenerCierreMensual(req.params.id);
  const buffer = await reportes.generarPdfCierreMensual(cierre);
  enviarPdf(res, buffer, `cierre-mensual-${String(cierre.periodo).slice(0, 7)}.pdf`);
});

const cierreMensualExcel = asyncHandler(async (req, res) => {
  const cierre = await service.obtenerCierreMensual(req.params.id);
  const buffer = await reportes.generarExcelCierreMensual(cierre);
  enviarExcel(res, buffer, `cierre-mensual-${String(cierre.periodo).slice(0, 7)}.xlsx`);
});

module.exports = {
  listarInventario,
  listarKardex,
  listarUnidadesDestino,
  listarProductos,
  listarLotesPorProducto,
  listarProveedores,
  crearProveedor,
  listarSolicitantes,
  crearSolicitante,
  siguienteNumeroIngreso,
  obtenerIngreso,
  crearIngreso,
  actualizarIngreso,
  ingresoPdf,
  ingresoExcel,
  siguienteNumeroSalida,
  obtenerSalida,
  crearSalida,
  actualizarSalida,
  salidaPdf,
  salidaExcel,
  procesarReembolso,
  obtenerReembolso,
  listarReporteIngresos,
  listarReporteSalidas,
  inventarioPdf,
  inventarioExcel,
  kardexPdf,
  obtenerResumenMensual,
  resumenMensualExcel,
  listarCierresMensuales,
  previewCierreMensual,
  previewProductoCierre,
  congelarCierreMensual,
  obtenerCierreMensual,
  cierreMensualPdf,
  cierreMensualExcel,
};
