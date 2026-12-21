const asyncHandler = require('../../middleware/async-handler');
const service = require('./cotizaciones.service');
const UfvService = require('../../services/ufv.service');
const autoriaPortal = require('./autoria-portal.service');

// ─── Planillas de Salarios ───────────────────────────────────────────────────

const listarPlanillas = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.portal?.empresaId || req.query.empresaId;
  res.json({ data: await service.listarPlanillas(empresaId, req.query) });
});

const obtenerPlanilla = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId;
  const planillaId = req.params.id || req.params.planillaId;
  res.json({ data: await service.obtenerPlanilla(empresaId, planillaId) });
});

const crearPlanilla = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.body.empresaId;
  res.status(201).json({ data: await service.crearPlanilla(empresaId, req.body || {}, req) });
});

const preRecepcionarPlanilla = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.body.empresaId;
  res.status(201).json({ data: await service.preRecepcionarPlanilla(empresaId, req.body || {}, req) });
});

const aprobarPlanillaVentanilla = asyncHandler(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario, true);
  const empresaId = req.params.empresaId;
  const planillaId = req.params.id || req.params.planillaId;
  res.json({ data: await service.aprobarPlanillaVentanilla(planillaId, req.body || {}, req, empresaId) });
});

// ─── Portal del Empleador ─────────────────────────────────────────────────────


const buscarPlanillaPorCut = asyncHandler(async (req, res) => {
  const codigo = req.params.codigo || req.query.cut || req.query.codigo || req.query.q;
  res.json({ data: await service.buscarPlanillaPorCut(codigo) });
});

const buscarPlanillaPorCutPropia = asyncHandler(async (req, res) => {
  const codigo = req.params.codigo || req.query.cut || req.query.codigo;
  res.json({ data: await service.buscarPlanillaPorCutPropia(codigo, req.portal.empresaId) });
});

const registrarNuevoAccesoPortal = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.registrarNuevoAccesoPortal(req.body || {}) });
});

const solicitarRecuperacionPortal = asyncHandler(async (req, res) => {
  res.json({ data: await service.solicitarRecuperacionPortal(req.body || {}) });
});

const confirmarRecuperacionPortal = asyncHandler(async (req, res) => {
  res.json({ data: await service.confirmarRecuperacionPortal(req.body || {}) });
});

const cambiarPasswordPortal = asyncHandler(async (req, res) => {
  res.json({ data: await service.cambiarPasswordPortal(req.body || {}, require('../gestion-planillas/acceso-portal').tokenDe(req)) });
});

const autenticarEmpleadorPortal = asyncHandler(async (req, res) => {
  res.json({ data: await service.autenticarEmpleadorPortal(req.body || {}) });
});

const listarEmpresasDemoPortal = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarEmpresasDemoPortal() });
});

const autogenerarPlanillaPortal = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.query.empresaId;
  const gestion = req.query.gestion || req.query.periodoGestion;
  const mes = req.query.mes || req.query.periodoMes;
  res.json({ data: await service.autogenerarBorradorPlanilla(empresaId, gestion, mes) });
});

const declararPlanillaEnLineaPortal = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.body.empresaId;
  res.status(201).json({ data: await service.declararPlanillaEnLineaPortal(empresaId, req.body || {}, req) });
});

const listarMisDeclaracionesPortal = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId;
  res.json({ data: await service.listarMisDeclaracionesPortal(empresaId) });
});

const obtenerPeriodosSugeridosPortal = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.query.empresaId;
  const portalPeriodos = require('./portal-empleador-periodos.service');
  res.json({ data: await portalPeriodos.obtenerPeriodosSugeridos(empresaId) });
});

const actualizarPlanilla = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizarPlanilla(req.params.id, req.body || {}, req) });
});

const cambiarEstadoPlanilla = asyncHandler(async (req, res) => {
  res.json({ data: await service.cambiarEstadoPlanilla(req.params.id, req.body?.estado, req) });
});

const eliminarPlanilla = asyncHandler(async (req, res) => {
  res.json({ data: await service.eliminarPlanilla(req.params.id) });
});

// ─── Cálculo y Simulación de Aporte ──────────────────────────────────────────

const calcularAporte = asyncHandler(async (req, res) => {
  res.json({ data: service.calcularAporte(req.body || {}) });
});

// ─── Matriz de Control de Aportes ────────────────────────────────────────────

const obtenerMatriz = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId;
  const gestion = req.query.gestion || req.query.periodoGestion || null;
  res.json({ data: await service.obtenerMatriz(empresaId, gestion) });
});

const listarMatriz = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarMatriz(req.query) });
});

const registrarPago = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.body.empresaId;
  res.json({ data: await service.registrarPago(empresaId, req.body || {}, req) });
});

// ─── Liquidación de Mora (DS 25714) ──────────────────────────────────────────

const liquidarMora = asyncHandler(async (req, res) => {
  const planillaId = req.params.planillaId || req.params.id;
  res.status(201).json({ data: await service.liquidarMora(planillaId, req.body || {}, req) });
});

const listarLiquidacionesPorPlanilla = asyncHandler(async (req, res) => {
  const planillaId = req.params.planillaId || req.params.id;
  res.json({ data: await service.listarLiquidacionesPorPlanilla(planillaId) });
});

// ─── Bloqueo Preventivo por Mora ─────────────────────────────────────────────

const consultarBloqueo = asyncHandler(async (req, res) => {
  res.json({ data: await service.consultarBloqueo(req.params.empresaId) });
});

const listarBloqueosPorEmpresa = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarBloqueosPorEmpresa(req.params.empresaId) });
});

const activarBloqueo = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.activarBloqueo(req.params.empresaId, req.body || {}, req) });
});

const levantarBloqueo = asyncHandler(async (req, res) => {
  const payload = {
    motivo: req.body?.motivo || req.body?.motivoLevantamiento,
    usuarioId: req.body?.usuarioId || req.usuario?.id,
  };
  res.json({ data: await service.levantarBloqueo(req.params.empresaId, payload, req) });
});

// ─── Convenios de Pago ───────────────────────────────────────────────────────

const crearConvenio = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crearConvenio(req.body || {}, req) });
});

const listarConvenios = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarConvenios(req.query) });
});

const listarConveniosPorEmpresa = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarConvenios({ empresaId: req.params.empresaId }) });
});

const obtenerConvenio = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerConvenio(req.params.id) });
});

const actualizarDatosInformeTecnicoConvenio = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizarDatosInformeTecnicoConvenio(req.params.id, req.body || {}) });
});

const pagarCuota = asyncHandler(async (req, res) => {
  res.json({ data: await service.pagarCuota(req.params.cuotaId, req.body || {}, req) });
});

const registrarIncumplimientoCuota = asyncHandler(async (req, res) => {
  res.json({ data: await service.registrarIncumplimientoCuota(req.params.cuotaId, req.body || {}, req) });
});

const ampliarCuotaConvenio = asyncHandler(async (req, res) => {
  res.json({ data: await service.ampliarCuotaConvenio(req.params.cuotaId, req.body || {}, req) });
});

const obtenerSenalConvenioPortal = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.query.empresaId;
  const fechaPago = req.query.fechaPago || req.query.fecha || null;
  res.json({ data: await service.obtenerSenalConvenioPortal(empresaId, fechaPago) });
});

const listarHabilitacionesPlanillasConvenio = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarHabilitacionesPlanillasConvenio() });
});

const obtenerHabilitacionPlanillasEmpresa = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.query.empresaId;
  res.json({ data: await service.obtenerHabilitacionPlanillasEmpresa(empresaId) });
});

const subirPlanillaEndeudamientoPortal = asyncHandler(async (req, res) => {
  const empresaId = req.portalEmpresaId || req.params.empresaId;
  res.status(201).json({ data: await service.subirPlanillaEndeudamientoPortal(empresaId, req.body || {}) });
});

const configurarHabilitacionPlanillasEmpresa = asyncHandler(async (req, res) => {
  res.json({ data: await service.configurarHabilitacionPlanillasEmpresa(req.body || {}, req) });
});

const resolverConvenioPorIncumplimiento = asyncHandler(async (req, res) => {
  res.json({ data: await service.resolverConvenioPorIncumplimiento(req.params.id, req.body || {}, req) });
});

const consultarUfvTablaAmortizacion = asyncHandler(async (req, res) => {
  const fecha = req.params.fecha || req.query.fecha || new Date().toISOString().slice(0, 10);
  res.json({ data: await service.obtenerUfvTablaAmortizacion(fecha) });
});

const verificarComprobanteConvenio = asyncHandler(async (req, res) => {
  const numero = req.query.numero || '';
  const empresaId = req.query.empresaId || null;
  res.json({ data: await service.verificarDisponibilidadComprobanteConvenio(numero, empresaId) });
});

const obtenerDesgloseDeudaConvenioEmpresa = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.query.empresaId;
  const fechaReporte = req.query.fechaReporte || req.query.fecha || null;
  res.json({ data: await service.obtenerDesgloseDeudaConvenioEmpresa(empresaId, fechaReporte) });
});

const listarResumenMoraEmpresas = asyncHandler(async (_req, res) => {
  res.json({ data: await service.listarResumenMoraEmpresas() });
});

const exportarExcelTablaAmortizacion = asyncHandler(async (req, res) => {
  let payload = req.body || {};
  if (req.params.id) {
    const conv = await service.obtenerConvenio(req.params.id);
    payload = {
      ...(conv.metadataAmortizacion || {}),
      numeroConvenio: conv.numeroConvenio,
      numeroCuotas: conv.numeroCuotas,
      cuotaInicial: conv.cuotaInicial,
      cuotas: conv.cuotas,
    };
  }
  const buffer = await service.generarExcelTablaAmortizacion(payload);
  const nombreArchivo = `TABLA_AMORTIZACIONES_DS25714_${String(payload.empresaNombre || 'CONVENIO')
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .slice(0, 35)}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${nombreArchivo}"`);
  res.send(buffer);
});

// ─── Cobranza Coactiva (Notas de Aviso, Notas de Cargo, Informes) ─────────────

const listarNotasAviso = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarNotasAviso(req.query) });
});

const crearNotaAviso = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crearNotaAviso(req.body || {}, req) });
});

const subirPdfFirmadoNotaAviso = asyncHandler(async (req, res) => {
  res.json({ data: await service.subirPdfFirmadoNotaAviso(req.params.id, req.file) });
});

const descargarPdfFirmadoNotaAviso = asyncHandler(async (req, res) => {
  const doc = await service.obtenerPdfFirmadoNotaAviso(req.params.id);
  require('../trazabilidad-documental/control-emision').autorizarPdf(res, 'RECIBIDO');
  res.setHeader('Content-Type', doc.mime || 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${doc.nombreOriginal}"`);
  res.send(doc.buffer);
});

const listarNotasCargo = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarNotasCargo(req.query) });
});

const crearNotaCargo = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crearNotaCargo(req.body || {}, req) });
});

const subirPdfFirmadoNotaCargo = asyncHandler(async (req, res) => {
  res.json({ data: await service.subirPdfFirmadoNotaCargo(req.params.id, req.file) });
});

const descargarPdfFirmadoNotaCargo = asyncHandler(async (req, res) => {
  const doc = await service.obtenerPdfFirmadoNotaCargo(req.params.id);
  require('../trazabilidad-documental/control-emision').autorizarPdf(res, 'RECIBIDO');
  res.setHeader('Content-Type', doc.mime || 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${doc.nombreOriginal}"`);
  res.send(doc.buffer);
});

const subirPdfFirmadoConvenio = asyncHandler(async (req, res) => {
  res.json({ data: await service.subirPdfFirmadoConvenio(req.params.id, req.file) });
});

const descargarPdfFirmadoConvenio = asyncHandler(async (req, res) => {
  const doc = await service.obtenerPdfFirmadoConvenio(req.params.id);
  require('../trazabilidad-documental/control-emision').autorizarPdf(res, 'RECIBIDO');
  res.setHeader('Content-Type', doc.mime || 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${doc.nombreOriginal}"`);
  res.send(doc.buffer);
});

const listarInformesCoactivos = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarInformesCoactivos(req.query) });
});

const crearInformeCoactivo = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crearInformeCoactivo(req.body || {}, req) });
});

const listarSanciones = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarSanciones(req.query) });
});

const sincronizarUfvManual = asyncHandler(async (req, res) => {
  const resultado = await UfvService.sincronizarMesCompletoBCB();
  res.json({
    exito: true,
    mensaje: 'Sincronización mensual de UFVs completada exitosamente desde el Banco Central de Bolivia (BCB)',
    data: resultado,
  });
});

const consultarUfv = asyncHandler(async (req, res) => {
  const fecha = req.params.fecha || req.query.fecha || new Date();
  const valor = await UfvService.obtenerUfv(fecha);
  res.json({
    exito: true,
    data: {
      fecha,
      valorUfv: valor,
    },
  });
});

const previsualizarLiquidacionPortal = asyncHandler(async (req, res) => {
  const empId = req.portal?.empresaId || req.body?.empresaId || null;
  res.json({ data: await service.previsualizarLiquidacionPortal(req.body || {}, empId) });
});

const obtenerReferenciaAutoria = asyncHandler(async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ data: autoriaPortal.obtenerReferenciaPublica() });
});

const registrarAlertaAutoria = asyncHandler(async (req, res) => {
  const resultado = await autoriaPortal.registrarAlertaCliente(req.body || {});
  res.status(202).json({ data: resultado });
});

module.exports = {
  previsualizarLiquidacionPortal,
  sincronizarUfvManual,
  consultarUfv,
  listarPlanillas,
  obtenerPlanilla,
  crearPlanilla,
  preRecepcionarPlanilla,
  aprobarPlanillaVentanilla,
  actualizarPlanilla,
  cambiarEstadoPlanilla,
  eliminarPlanilla,
  calcularAporte,
  obtenerMatriz,
  listarMatriz,
  registrarPago,
  liquidarMora,
  listarLiquidacionesPorPlanilla,
  consultarBloqueo,
  listarBloqueosPorEmpresa,
  activarBloqueo,
  levantarBloqueo,
  crearConvenio,
  listarConvenios,
  listarConveniosPorEmpresa,
  verificarComprobanteConvenio,
  obtenerConvenio,
  actualizarDatosInformeTecnicoConvenio,
  pagarCuota,
  ampliarCuotaConvenio,
  registrarIncumplimientoCuota,
  resolverConvenioPorIncumplimiento,
  consultarUfvTablaAmortizacion,
  exportarExcelTablaAmortizacion,
  obtenerDesgloseDeudaConvenioEmpresa,
  listarResumenMoraEmpresas,
  listarHabilitacionesPlanillasConvenio,
  obtenerHabilitacionPlanillasEmpresa,
  subirPlanillaEndeudamientoPortal,
  configurarHabilitacionPlanillasEmpresa,
  listarNotasAviso,
  crearNotaAviso,
  subirPdfFirmadoNotaAviso,
  descargarPdfFirmadoNotaAviso,
  listarNotasCargo,
  crearNotaCargo,
  subirPdfFirmadoNotaCargo,
  descargarPdfFirmadoNotaCargo,
  subirPdfFirmadoConvenio,
  descargarPdfFirmadoConvenio,
  listarInformesCoactivos,
  crearInformeCoactivo,
  listarSanciones,
  buscarPlanillaPorCut,
  buscarPlanillaPorCutPropia,
  registrarNuevoAccesoPortal,
  solicitarRecuperacionPortal,
  confirmarRecuperacionPortal,
  cambiarPasswordPortal,
  // Portal del Empleador
  autenticarEmpleadorPortal,
  listarEmpresasDemoPortal,
  autogenerarPlanillaPortal,
  declararPlanillaEnLineaPortal,
  listarMisDeclaracionesPortal,
  obtenerPeriodosSugeridosPortal,
  obtenerSenalConvenioPortal,
  obtenerReferenciaAutoria,
  registrarAlertaAutoria,
};
