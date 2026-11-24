const asyncHandler = require('../../middleware/async-handler');
const service = require('./cotizaciones.service');
const UfvService = require('../../services/ufv.service');
const ApiError = require('../../utils/api-error');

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

const descargarPlantillaOvt = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.query.empresaId;
  const gestion = req.query.gestion || req.query.periodoGestion || new Date().getFullYear();
  const mes = req.query.mes || req.query.periodoMes || new Date().getMonth() + 1;

  const buffer = req.portal ? await require('../gestion-planillas/plantilla-portal').generar(req.portal.empresaId, gestion, mes)
    : await service.generarPlantillaOvtExcel(empresaId, gestion, mes);

  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="Planilla_Sueldos_Ministerio_Trabajo_OVT.xlsx"');
  res.send(buffer);
});

const importarPlanillaExcel = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.body.empresaId;
  const gestion = req.body.gestion || req.body.periodoGestion || new Date().getFullYear();
  const mes = req.body.mes || req.body.periodoMes || new Date().getMonth() + 1;
  const buffer = req.file?.buffer;

  if (!buffer) {
    throw new ApiError(400, 'archivo_requerido', 'Debe adjuntar un archivo Excel (.xlsx/.xls) o CSV en el campo "archivo"');
  }

  const data = await service.importarPlanillaExcel(empresaId, gestion, mes, buffer, req);
  res.status(201).json({ data });
});

// ─── Portal del Empleador ─────────────────────────────────────────────────────


const buscarPlanillaPorCut = asyncHandler(async (req, res) => {
  const codigo = req.params.codigo || req.query.cut || req.query.codigo || req.query.q;
  res.json({ data: await service.buscarPlanillaPorCut(codigo) });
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

const preDeclararPlanillaExcelPortal = asyncHandler(async (req, res) => {
  const empresaId = req.params.empresaId || req.body.empresaId;
  const gestion = req.body.gestion || req.body.periodoGestion || new Date().getFullYear();
  const mes = req.body.mes || req.body.periodoMes || new Date().getMonth() + 1;
  const buffer = req.file?.buffer;

  if (!buffer) {
    throw new ApiError(400, 'archivo_requerido', 'Debe adjuntar un archivo Excel (.xlsx/.xls) o CSV en el campo "archivo"');
  }

  const data = await service.preDeclararPlanillaExcelPortal(empresaId, gestion, mes, buffer, req);
  res.status(201).json({ data });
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

const pagarCuota = asyncHandler(async (req, res) => {
  res.json({ data: await service.pagarCuota(req.params.cuotaId, req.body || {}, req) });
});

// ─── Cobranza Coactiva (Notas de Aviso, Notas de Cargo, Informes) ─────────────

const listarNotasAviso = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarNotasAviso(req.query) });
});

const crearNotaAviso = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crearNotaAviso(req.body || {}, req) });
});

const listarNotasCargo = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarNotasCargo(req.query) });
});

const crearNotaCargo = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crearNotaCargo(req.body || {}, req) });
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

module.exports = {
  previsualizarLiquidacionPortal,
  sincronizarUfvManual,
  consultarUfv,
  listarPlanillas,
  obtenerPlanilla,
  crearPlanilla,
  preRecepcionarPlanilla,
  aprobarPlanillaVentanilla,
  descargarPlantillaOvt,
  importarPlanillaExcel,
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
  obtenerConvenio,
  pagarCuota,
  listarNotasAviso,
  crearNotaAviso,
  listarNotasCargo,
  crearNotaCargo,
  listarInformesCoactivos,
  crearInformeCoactivo,
  listarSanciones,
  buscarPlanillaPorCut,
  cambiarPasswordPortal,
  // Portal del Empleador
  autenticarEmpleadorPortal,
  listarEmpresasDemoPortal,
  autogenerarPlanillaPortal,
  declararPlanillaEnLineaPortal,
  preDeclararPlanillaExcelPortal,
  listarMisDeclaracionesPortal,
  obtenerPeriodosSugeridosPortal,
};
