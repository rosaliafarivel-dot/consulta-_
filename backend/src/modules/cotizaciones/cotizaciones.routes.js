const { Router } = require('express');
const multer = require('multer');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const controller = require('./cotizaciones.controller');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

function procesarSubidaArchivo(req, res, next) {
  upload.any()(req, res, (err) => {
    if (err) return next(err);
    if (req.files && req.files.length > 0) {
      req.file = req.files.find((f) => f.fieldname === 'archivo' || f.fieldname === 'file') || req.files[0];
    }
    next();
  });
}

// ─── Rutas anidadas bajo /api/empresas/:empresaId/cotizaciones ────────────────
const porEmpresa = Router({ mergeParams: true });

// * GET  /api/empresas/:empresaId/cotizaciones/planillas
porEmpresa.get('/planillas', authJwt, controller.listarPlanillas);

// * POST /api/empresas/:empresaId/cotizaciones/planillas
porEmpresa.post('/planillas', authJwt, controller.crearPlanilla);

// * POST /api/empresas/:empresaId/cotizaciones/planillas/pre-recepcion
porEmpresa.post('/planillas/pre-recepcion', authJwt, controller.preRecepcionarPlanilla);

// * POST /api/empresas/:empresaId/cotizaciones/planillas/:id/aprobar-ventanilla
porEmpresa.post('/planillas/:id/aprobar-ventanilla', authJwt, controller.aprobarPlanillaVentanilla);

// * GET  /api/empresas/:empresaId/cotizaciones/planillas/:id
porEmpresa.get('/planillas/:id', authJwt, controller.obtenerPlanilla);

// * GET  /api/empresas/:empresaId/cotizaciones/matriz
porEmpresa.get('/matriz', authJwt, controller.obtenerMatriz);

// * POST /api/empresas/:empresaId/cotizaciones/pagos
porEmpresa.post('/pagos', authJwt, controller.registrarPago);

// * GET  /api/empresas/:empresaId/cotizaciones/bloqueo
porEmpresa.get('/bloqueo', authJwt, controller.consultarBloqueo);

// * POST /api/empresas/:empresaId/cotizaciones/bloqueo/levantar
porEmpresa.post('/bloqueo/levantar', authJwt, controller.levantarBloqueo);

// Adicionales de empresa
porEmpresa.post('/bloqueo/activar', authJwt, controller.activarBloqueo);
porEmpresa.get('/bloqueos', authJwt, controller.listarBloqueosPorEmpresa);
porEmpresa.get('/convenios', authJwt, controller.listarConveniosPorEmpresa);

// ─── Rutas directas bajo /api/cotizaciones ────────────────────────────────────
const general = Router();
general.use('/gestion-planillas', require('../gestion-planillas/gestion.routes'));
general.use('/estado-ingresos', require('../gestion-planillas/estado-ingresos.routes'));
general.use('/kardex', require('../gestion-planillas/kardex.routes'));
general.use('/matriz-general', require('../gestion-planillas/matriz-general.routes'));
general.get('/planillas/seguimiento', authJwt, require('../../middleware/async-handler')(async (req, res) => {
  res.json({ data: await require('./seguimiento-planillas.service').consultar(req.query) });
}));

const detalleMora = () => require('./detalle-mora.service');
const notifMora = () => require('./notificaciones-mora/notificaciones-mora.service');
const asyncH = require('../../middleware/async-handler');
const rolesMora = ['admin', 'cotizaciones', 'juridica'];
const rolesJuridicos = ['admin', 'juridica'];
const accesoMora = requireRole(...rolesMora);
const accesoJuridico = requireRole(...rolesJuridicos);
const emitirConvenios = () => require('../trazabilidad-documental/convenios');
const registroDocumental = () => require('../trazabilidad-documental/documentos.service');

general.post('/convenios/:id/documentos/amortizacion', authJwt, asyncH(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario);
  registroDocumental().enviar(res, await emitirConvenios().deConvenio(req.params.id, 'AMORTIZACION', null, req.usuario));
}));
general.post('/convenios/:id/documentos/informe-tecnico', authJwt, asyncH(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario);
  registroDocumental().enviar(res, await emitirConvenios().deConvenio(req.params.id, 'INFORME_TECNICO', null, req.usuario));
}));
general.post('/convenios/:id/cuotas/:cuotaId/documentos/recibo', authJwt, asyncH(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario);
  registroDocumental().enviar(res, await emitirConvenios().deConvenio(req.params.id, 'RECIBO_CUOTA', req.params.cuotaId, req.usuario));
}));
general.post('/convenios/:id/cuotas/:cuotaId/documentos/orden-deposito', authJwt, asyncH(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario);
  registroDocumental().enviar(res, await emitirConvenios().ordenCuota(req.params.id, req.params.cuotaId, req.body, { usuario: req.usuario }));
}));
general.post('/convenios/empresas/:empresaId/documentos/orden-inicial', authJwt, asyncH(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario);
  registroDocumental().enviar(res, await emitirConvenios().ordenInicial(req.params.empresaId, req.body, req.usuario));
}));
for (const [ruta, tipo] of [
  ['notas-aviso', 'NOTA_AVISO'], ['notas-cargo', 'NOTA_CARGO'], ['informes-coactivos', 'INFORME_COACTIVO'],
]) {
  general.post('/' + ruta + '/:id/documento', authJwt, accesoMora, asyncH(async (req, res) => {
    registroDocumental().enviar(res, await emitirConvenios().deCobranza(req.params.id, tipo, req.usuario));
  }));
}
const mora = Router();
general.use('/reportes/detalle-mora', mora);
mora.use(authJwt, accesoMora, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
mora.get('/', asyncH(async (req, res) => {
  const data = await detalleMora().consultar(req.query);
  res.json({ success: true, data: { ...data, puedeCongelar: rolesJuridicos.includes(req.usuario.rolCodigo) } });
}));
mora.get('/archivo', asyncH(async (req, res) => {
  res.json({ data: await detalleMora().buscarHistorico(req.query.q) });
}));
mora.post('/notificar-automatico', asyncH(async (req, res) => {
  res.json({ success: true, data: await notifMora().ejecutarNotificacionesAutomaticas({ usuarioId: req.usuario?.id ?? null, soloSimulacion: req.body?.soloSimulacion === true }) });
}));
mora.get('/:empresaId/vista-previa', asyncH(async (req, res) => {
  res.json({ success: true, data: await notifMora().vistaPreviaEmpresa(req.params.empresaId, { etapa: req.query.etapa }) });
}));
mora.post('/:empresaId/notificar', asyncH(async (req, res) => {
  const { canales, forzarReenvio, etapa } = req.body || {};
  res.json({ success: true, data: await notifMora().notificarEmpresaManual(req.params.empresaId, { canales: Array.isArray(canales) ? canales : [], forzarReenvio: forzarReenvio === true, etapa, usuarioId: req.usuario?.id ?? null }) });
}));
mora.get('/:empresaId/notificaciones', asyncH(async (req, res) => {
  res.json({ success: true, data: await notifMora().listarHistorialNotificaciones(req.params.empresaId) });
}));
mora.get('/:empresaId/nota-aviso-pdf', asyncH(async (req, res) => {
  const etapa = req.query.etapa === 'NOTA_DE_CARGO' ? 'NOTA_DE_CARGO' : 'NOTA_DE_AVISO';
  const doc = await notifMora().generarPdfEtapaEmpresa(req.params.empresaId, etapa, { usuarioId: req.usuario?.id ?? null });
  return registroDocumental().enviar(res, doc);
}));
mora.get('/:empresaId', asyncH(async (req, res) => {
  res.json({ data: await detalleMora().consultarEmpresa(req.params.empresaId) });
}));
mora.post('/:empresaId/documentos/detalle', asyncH(async (req, res) => {
  registroDocumental().enviar(res, await require('../trazabilidad-documental/mora').emitirDetalle(req.params.empresaId, req.body, req.usuario));
}));
mora.get('/:empresaId/historico', asyncH(async (req, res) => {
  res.json({ data: await detalleMora().historial(req.params.empresaId, req.query) });
}));
mora.get('/:empresaId/historico/:corteId', asyncH(async (req, res) => {
  res.json({ data: await detalleMora().detalleCorte(req.params.empresaId, req.params.corteId) });
}));
mora.get('/:empresaId/congelamientos/previsualizar', accesoJuridico, asyncH(async (req, res) => {
  res.json({ data: await detalleMora().previsualizarCongelamiento(req.params.empresaId, req.query.fecha, req.query.informeId) });
}));
const respaldoMora = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, fields: 6, files: 1 } });
mora.post('/:empresaId/congelamientos', accesoJuridico, respaldoMora.single('respaldo'), asyncH(async (req, res) => {
  res.status(201).json({ data: await detalleMora().congelar(req.params.empresaId, req.body || {}, req.usuario.id, req.file) });
}));
mora.get('/:empresaId/congelamientos/:congelamientoId/respaldo', asyncH(async (req, res) => {
  const archivo = await detalleMora().respaldoCongelamiento(req.params.empresaId, req.params.congelamientoId);
  require('../trazabilidad-documental/control-emision').autorizarPdf(res, 'RECIBIDO');
  res.attachment('respaldo-congelamiento.pdf').type('application/pdf').send(archivo);
}));
mora.post('/:empresaId/periodos/:periodo/:documento', asyncH(async (req, res) => {
  const { empresaId, periodo, documento } = req.params;
  res.status(201).json({ data: await detalleMora().emitirDocumento(empresaId, periodo, documento, req.usuario.id) });
}));
// * POST /api/cotizaciones/calcular-aporte
general.post('/calcular-aporte', authJwt, controller.calcularAporte);

// * POST /api/cotizaciones/planillas/:planillaId/liquidar-mora
general.post('/planillas/:planillaId/liquidar-mora', authJwt, controller.liquidarMora);
general.post('/planillas/:id/liquidar-mora', authJwt, controller.liquidarMora);
general.get('/planillas/:id/liquidaciones', authJwt, controller.listarLiquidacionesPorPlanilla);

// Planillas directas
general.get('/planillas', authJwt, controller.listarPlanillas);
general.post('/planillas/pre-recepcion', authJwt, controller.preRecepcionarPlanilla);
general.post('/planillas/:id/aprobar-ventanilla', authJwt, controller.aprobarPlanillaVentanilla);
general.get('/planillas/buscar-cut/:codigo', authJwt, controller.buscarPlanillaPorCut);
general.get('/planillas/buscar-cut', authJwt, controller.buscarPlanillaPorCut);
general.get('/planillas/:id', authJwt, controller.obtenerPlanilla);
general.put('/planillas/:id', authJwt, controller.actualizarPlanilla);
general.patch('/planillas/:id/estado', authJwt, controller.cambiarEstadoPlanilla);
general.delete('/planillas/:id', authJwt, controller.eliminarPlanilla);

// Matriz general
general.get('/matriz', authJwt, controller.listarMatriz);

// ─── Cotizaciones UFV (Banco Central de Bolivia) ─────────────────────────────
// * POST /api/cotizaciones/ufv/sync (Fuerza sincronización mensual bajo demanda)
general.post('/ufv/sync', controller.sincronizarUfvManual);
// * GET  /api/cotizaciones/ufv/hoy (Consulta valor UFV del día)
general.get('/ufv/hoy', controller.consultarUfv);
// * GET  /api/cotizaciones/ufv/:fecha (Consulta valor UFV de una fecha específica YYYY-MM-DD)
general.get('/ufv/:fecha', controller.consultarUfv);

// * POST /api/cotizaciones/convenios
general.post('/convenios', authJwt, controller.crearConvenio);
general.get('/convenios', authJwt, controller.listarConvenios);
general.get('/convenios/ufv/:fecha', authJwt, controller.consultarUfvTablaAmortizacion);
general.get('/convenios/ufv', authJwt, controller.consultarUfvTablaAmortizacion);
general.get('/convenios/empresas-resumen-mora', authJwt, controller.listarResumenMoraEmpresas);
general.get('/convenios/deuda-empresa/:empresaId', authJwt, controller.obtenerDesgloseDeudaConvenioEmpresa);
general.post('/convenios/exportar-excel', authJwt, controller.exportarExcelTablaAmortizacion);
general.get('/convenios/:id/exportar-excel', authJwt, controller.exportarExcelTablaAmortizacion);
general.post('/convenios/:id/archivo-firmado', authJwt, procesarSubidaArchivo, controller.subirPdfFirmadoConvenio);
general.get('/convenios/:id/archivo-firmado', authJwt, controller.descargarPdfFirmadoConvenio);
general.get('/convenios/comprobantes/verificar', authJwt, controller.verificarComprobanteConvenio);
general.get('/convenios/habilitaciones-planillas', authJwt, controller.listarHabilitacionesPlanillasConvenio);
general.get('/convenios/habilitaciones-planillas/:empresaId', authJwt, controller.obtenerHabilitacionPlanillasEmpresa);
general.post('/convenios/habilitaciones-planillas', authJwt, controller.configurarHabilitacionPlanillasEmpresa);
general.patch('/convenios/:id/informe-tecnico', authJwt, controller.actualizarDatosInformeTecnicoConvenio);
general.get('/convenios/:id', authJwt, controller.obtenerConvenio);

// * POST /api/cotizaciones/convenios/cuotas/:cuotaId/pagar
general.post('/convenios/cuotas/:cuotaId/pagar', authJwt, controller.pagarCuota);
general.post('/convenios/cuotas/:cuotaId/incumplir', authJwt, controller.registrarIncumplimientoCuota);
general.post('/convenios/cuotas/:cuotaId/ampliar', authJwt, controller.ampliarCuotaConvenio);
general.post('/convenios/:id/resolver', authJwt, controller.resolverConvenioPorIncumplimiento);

// Cobranza Coactiva
general.get('/notas-aviso', authJwt, accesoMora, controller.listarNotasAviso);
general.post('/notas-aviso', authJwt, accesoMora, controller.crearNotaAviso);
general.post('/notas-aviso/:id/archivo-firmado', authJwt, accesoMora, procesarSubidaArchivo, controller.subirPdfFirmadoNotaAviso);
general.get('/notas-aviso/:id/archivo-firmado', authJwt, accesoMora, controller.descargarPdfFirmadoNotaAviso);
general.get('/notas-cargo', authJwt, accesoMora, controller.listarNotasCargo);
general.post('/notas-cargo', authJwt, accesoMora, controller.crearNotaCargo);
general.post('/notas-cargo/:id/archivo-firmado', authJwt, accesoMora, procesarSubidaArchivo, controller.subirPdfFirmadoNotaCargo);
general.get('/notas-cargo/:id/archivo-firmado', authJwt, accesoMora, controller.descargarPdfFirmadoNotaCargo);
general.get('/informes-coactivos', authJwt, accesoMora, controller.listarInformesCoactivos);
general.post('/informes-coactivos', authJwt, accesoMora, controller.crearInformeCoactivo);
general.get('/sanciones', authJwt, controller.listarSanciones);

// ─── Portal del Empleador (Externo / Aislado) ──────────────────────────────
const portalEmpleador = Router();


// * POST /api/portal-empleador/auth
const acceso = require('../gestion-planillas/acceso-portal');
portalEmpleador.post('/auth', acceso.limitarIntentos, controller.autenticarEmpleadorPortal);
const asyncPortal = require('../../middleware/async-handler');
const demoLocal = require('../gestion-planillas/accesos-demo-locales');
portalEmpleador.get('/accesos-demo', demoLocal.soloDemoLocal, acceso.limitarIntentos,
  asyncPortal(async (req, res) => res.json({ data: await demoLocal.listar() })));
portalEmpleador.post('/accesos-demo/auth', demoLocal.soloDemoLocal, acceso.limitarIntentos,
  asyncPortal(async (req, res) => res.json({ data: await demoLocal.iniciar(req.body?.numeroPatronal) })));
portalEmpleador.get('/sesion', acceso.autenticarPeticion, (req, res) => res.json({ data: acceso.perfilEmpresa(req.portal) }));
portalEmpleador.use(acceso.autenticarPeticion, acceso.limitarEmpresa);
portalEmpleador.use('/validacion-planillas', require('../validacion-planillas/routes'));
portalEmpleador.param('empresaId', (req, res, next) => acceso.limitarEmpresa(req, res, next));
portalEmpleador.post('/liquidacion/previsualizar', acceso.bloquearSiProcesoCoactivo, controller.previsualizarLiquidacionPortal);
portalEmpleador.get('/eventos', asyncPortal((req, res) => require('../gestion-planillas/tiempo-real').emitir(req, res, async () => (await acceso.identidad(acceso.tokenDe(req))).empresaId)));
portalEmpleador.get('/cambios', asyncPortal(async (req, res) => res.json({ data: { revision: await require('../gestion-planillas/tiempo-real').revision(req.portal.empresaId) } })));

portalEmpleador.post('/cambiar-password', controller.cambiarPasswordPortal);
portalEmpleador.get('/tramites/:codigo', asyncPortal(async (req, res) => res.json({ data: await require('../gestion-planillas/portal-integracion.service').consultaPropia(req.params.codigo, req.portal.empresaId) })));
portalEmpleador.get('/tramites/:codigo/representante-pagador', asyncPortal(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json({ data: await require('../gestion-planillas/representante-pagador').consultar(req.portal.empresaId, req.params.codigo) });
}));
portalEmpleador.patch('/tramites/:codigo/representante-pagador', asyncPortal(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const { empresaId, ...cambio } = req.body || {};
  res.json({ data: await require('../gestion-planillas/representante-pagador').cambiar(req.portal.empresaId, req.params.codigo, cambio) });
}));
portalEmpleador.post('/tramites/:codigo/documentos/:tipo', asyncPortal(async (req, res) => {
  const doc = await require('../trazabilidad-documental/portal').propio(req.params.codigo, req.portal.empresaId, req.params.tipo);
  require('../trazabilidad-documental/documentos.service').enviar(res, doc);
}));
portalEmpleador.get('/tramites/:codigo/documentos-emitidos', asyncPortal(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  res.json({ data: await require('../trazabilidad-documental/portal').listarTramite(req.params.codigo, req.portal.empresaId) });
}));
for (const tipo of ['recibo', 'complementaria']) {
  portalEmpleador.get(`/tramites/:codigo/${tipo}`, asyncPortal(async (req, res) => {
    const doc = await require('../gestion-planillas/recibos').documentoPropio(req.params.codigo, req.portal.empresaId, tipo === 'complementaria');
    require('../gestion-planillas/recibos').enviarRecibo(res, doc);
  }));
}

// * GET /api/portal-empleador/empresas/:empresaId/autogenerar-planilla (Modo Digital SIAT / Sin Excel)
portalEmpleador.get('/empresas/:empresaId/autogenerar-planilla', acceso.bloquearSiProcesoCoactivo, controller.autogenerarPlanillaPortal);
portalEmpleador.get('/autogenerar-planilla', acceso.bloquearSiProcesoCoactivo, controller.autogenerarPlanillaPortal);

// * POST /api/portal-empleador/empresas/:empresaId/declarar-en-linea (Grilla Web Interactiva)
portalEmpleador.post('/empresas/:empresaId/declarar-en-linea', acceso.bloquearSiProcesoCoactivo, controller.declararPlanillaEnLineaPortal);
portalEmpleador.post('/declarar-en-linea', acceso.bloquearSiProcesoCoactivo, controller.declararPlanillaEnLineaPortal);

// * GET /api/portal-empleador/empresas/:empresaId/periodos-sugeridos (Detector de mora y correlatividad)
portalEmpleador.get('/empresas/:empresaId/periodos-sugeridos', controller.obtenerPeriodosSugeridosPortal);
portalEmpleador.get('/periodos-sugeridos', controller.obtenerPeriodosSugeridosPortal);

// * GET /api/portal-empleador/empresas/:empresaId/mis-declaraciones
portalEmpleador.get('/empresas/:empresaId/mis-declaraciones', controller.listarMisDeclaracionesPortal);
portalEmpleador.get('/empresas/:empresaId/convenio-activo', controller.obtenerSenalConvenioPortal);
portalEmpleador.post('/convenios/:id/cuotas/:cuotaId/documentos/orden-deposito', asyncPortal(async (req, res) => {
  const doc = await emitirConvenios().ordenCuota(req.params.id, req.params.cuotaId, req.body, { empresaPortalId: req.portal.empresaId });
  registroDocumental().enviar(res, doc);
}));
portalEmpleador.get('/empresas/:empresaId/habilitacion-convenio', controller.obtenerHabilitacionPlanillasEmpresa);
portalEmpleador.post('/empresas/:empresaId/planilla-endeudamiento', controller.subirPlanillaEndeudamientoPortal);

module.exports = { porEmpresa, general, portalEmpleador };
