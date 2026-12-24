const { Router } = require('express');
const multer = require('multer');
const { autenticarCotizaciones, requireRole } = require('../cotizaciones/acceso-interno');
const controller = require('./cotizaciones.controller');
const service = require('./cotizaciones.service');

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
porEmpresa.get('/planillas', autenticarCotizaciones, controller.listarPlanillas);

// * POST /api/empresas/:empresaId/cotizaciones/planillas
porEmpresa.post('/planillas', autenticarCotizaciones, controller.crearPlanilla);

// * POST /api/empresas/:empresaId/cotizaciones/planillas/pre-recepcion
porEmpresa.post('/planillas/pre-recepcion', autenticarCotizaciones, controller.preRecepcionarPlanilla);

// * POST /api/empresas/:empresaId/cotizaciones/planillas/:id/aprobar-ventanilla
porEmpresa.post('/planillas/:id/aprobar-ventanilla', autenticarCotizaciones, controller.aprobarPlanillaVentanilla);

// * GET  /api/empresas/:empresaId/cotizaciones/planillas/:id
porEmpresa.get('/planillas/:id', autenticarCotizaciones, controller.obtenerPlanilla);

// * GET  /api/empresas/:empresaId/cotizaciones/matriz
porEmpresa.get('/matriz', autenticarCotizaciones, controller.obtenerMatriz);

// * POST /api/empresas/:empresaId/cotizaciones/pagos
porEmpresa.post('/pagos', autenticarCotizaciones, controller.registrarPago);

// * GET  /api/empresas/:empresaId/cotizaciones/bloqueo
porEmpresa.get('/bloqueo', autenticarCotizaciones, controller.consultarBloqueo);

// * POST /api/empresas/:empresaId/cotizaciones/bloqueo/levantar
porEmpresa.post('/bloqueo/levantar', autenticarCotizaciones, controller.levantarBloqueo);

// Adicionales de empresa
porEmpresa.post('/bloqueo/activar', autenticarCotizaciones, controller.activarBloqueo);
porEmpresa.get('/bloqueos', autenticarCotizaciones, controller.listarBloqueosPorEmpresa);
porEmpresa.get('/convenios', autenticarCotizaciones, controller.listarConveniosPorEmpresa);

// ─── Rutas directas bajo /api/cotizaciones ────────────────────────────────────
const general = Router();
general.use('/gestion-planillas', require('../gestion-planillas/gestion.routes'));
general.use('/estado-ingresos', require('../gestion-planillas/estado-ingresos.routes'));
general.use('/kardex', require('../gestion-planillas/kardex.routes'));
general.use('/matriz-general', require('../gestion-planillas/matriz-general.routes'));
general.get('/planillas/seguimiento', autenticarCotizaciones, require('../../middleware/async-handler')(async (req, res) => {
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

general.post('/convenios/:id/documentos/amortizacion', autenticarCotizaciones, asyncH(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario);
  registroDocumental().enviar(res, await emitirConvenios().deConvenio(req.params.id, 'AMORTIZACION', null, req.usuario));
}));
general.post('/convenios/:id/documentos/informe-tecnico', autenticarCotizaciones, asyncH(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario);
  registroDocumental().enviar(res, await emitirConvenios().deConvenio(req.params.id, 'INFORME_TECNICO', null, req.usuario));
}));
general.post('/convenios/:id/cuotas/:cuotaId/documentos/recibo', autenticarCotizaciones, asyncH(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario);
  registroDocumental().enviar(res, await emitirConvenios().deConvenio(req.params.id, 'RECIBO_CUOTA', req.params.cuotaId, req.usuario));
}));
general.post('/convenios/:id/cuotas/:cuotaId/documentos/orden-deposito', autenticarCotizaciones, asyncH(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario);
  registroDocumental().enviar(res, await emitirConvenios().ordenCuota(req.params.id, req.params.cuotaId, req.body, { usuario: req.usuario }));
}));
general.post('/convenios/empresas/:empresaId/documentos/orden-inicial', autenticarCotizaciones, asyncH(async (req, res) => {
  await require('../gestion-planillas/gestion.service').actor(req.usuario);
  registroDocumental().enviar(res, await emitirConvenios().ordenInicial(req.params.empresaId, req.body, req.usuario));
}));
for (const [ruta, tipo] of [
  ['notas-aviso', 'NOTA_AVISO'], ['notas-cargo', 'NOTA_CARGO'], ['informes-coactivos', 'INFORME_COACTIVO'],
]) {
  general.post('/' + ruta + '/:id/documento', autenticarCotizaciones, accesoMora, asyncH(async (req, res) => {
    registroDocumental().enviar(res, await emitirConvenios().deCobranza(req.params.id, tipo, req.usuario));
  }));
}
const mora = Router();
general.use('/reportes/detalle-mora', mora);
mora.use(autenticarCotizaciones, accesoMora, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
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
general.post('/calcular-aporte', autenticarCotizaciones, controller.calcularAporte);

// * POST /api/cotizaciones/planillas/:planillaId/liquidar-mora
general.post('/planillas/:planillaId/liquidar-mora', autenticarCotizaciones, controller.liquidarMora);
general.post('/planillas/:id/liquidar-mora', autenticarCotizaciones, controller.liquidarMora);
general.get('/planillas/:id/liquidaciones', autenticarCotizaciones, controller.listarLiquidacionesPorPlanilla);

// Planillas directas
general.get('/planillas', autenticarCotizaciones, controller.listarPlanillas);
general.post('/planillas/pre-recepcion', autenticarCotizaciones, controller.preRecepcionarPlanilla);
general.post('/planillas/:id/aprobar-ventanilla', autenticarCotizaciones, controller.aprobarPlanillaVentanilla);
general.get('/planillas/buscar-cut/:codigo', autenticarCotizaciones, controller.buscarPlanillaPorCut);
general.get('/planillas/buscar-cut', autenticarCotizaciones, controller.buscarPlanillaPorCut);
general.get('/planillas/:id', autenticarCotizaciones, controller.obtenerPlanilla);
general.put('/planillas/:id', autenticarCotizaciones, controller.actualizarPlanilla);
general.patch('/planillas/:id/estado', autenticarCotizaciones, controller.cambiarEstadoPlanilla);
general.delete('/planillas/:id', autenticarCotizaciones, controller.eliminarPlanilla);

// Matriz general
general.get('/matriz', autenticarCotizaciones, controller.listarMatriz);

// ─── Cotizaciones UFV (Banco Central de Bolivia) ─────────────────────────────
// * POST /api/cotizaciones/ufv/sync (Fuerza sincronización mensual bajo demanda)
general.post('/ufv/sync', autenticarCotizaciones, accesoMora, controller.sincronizarUfvManual);
// * GET  /api/cotizaciones/ufv/hoy (Consulta valor UFV del día)
general.get('/ufv/hoy', autenticarCotizaciones, controller.consultarUfv);
// * GET  /api/cotizaciones/ufv/:fecha (Consulta valor UFV de una fecha específica YYYY-MM-DD)
general.get('/ufv/:fecha', autenticarCotizaciones, controller.consultarUfv);

// * POST /api/cotizaciones/convenios
general.post('/convenios', autenticarCotizaciones, controller.crearConvenio);
general.get('/convenios', autenticarCotizaciones, controller.listarConvenios);
general.get('/convenios/ufv/:fecha', autenticarCotizaciones, controller.consultarUfvTablaAmortizacion);
general.get('/convenios/ufv', autenticarCotizaciones, controller.consultarUfvTablaAmortizacion);
general.get('/convenios/empresas-resumen-mora', autenticarCotizaciones, controller.listarResumenMoraEmpresas);
general.get('/convenios/deuda-empresa/:empresaId', autenticarCotizaciones, controller.obtenerDesgloseDeudaConvenioEmpresa);
general.post('/convenios/exportar-excel', autenticarCotizaciones, controller.exportarExcelTablaAmortizacion);
general.get('/convenios/:id/exportar-excel', autenticarCotizaciones, controller.exportarExcelTablaAmortizacion);
general.post('/convenios/:id/archivo-firmado', autenticarCotizaciones, procesarSubidaArchivo, controller.subirPdfFirmadoConvenio);
general.get('/convenios/:id/archivo-firmado', autenticarCotizaciones, controller.descargarPdfFirmadoConvenio);
general.get('/convenios/comprobantes/verificar', autenticarCotizaciones, controller.verificarComprobanteConvenio);
general.get('/convenios/habilitaciones-planillas', autenticarCotizaciones, controller.listarHabilitacionesPlanillasConvenio);
general.get('/convenios/habilitaciones-planillas/:empresaId', autenticarCotizaciones, controller.obtenerHabilitacionPlanillasEmpresa);
general.post('/convenios/habilitaciones-planillas', autenticarCotizaciones, controller.configurarHabilitacionPlanillasEmpresa);
general.patch('/convenios/:id/informe-tecnico', autenticarCotizaciones, controller.actualizarDatosInformeTecnicoConvenio);
general.get('/convenios/:id', autenticarCotizaciones, controller.obtenerConvenio);

// * POST /api/cotizaciones/convenios/cuotas/:cuotaId/pagar
general.post('/convenios/cuotas/:cuotaId/pagar', autenticarCotizaciones, controller.pagarCuota);
general.post('/convenios/cuotas/:cuotaId/incumplir', autenticarCotizaciones, controller.registrarIncumplimientoCuota);
general.post('/convenios/cuotas/:cuotaId/ampliar', autenticarCotizaciones, controller.ampliarCuotaConvenio);
general.post('/convenios/:id/resolver', autenticarCotizaciones, controller.resolverConvenioPorIncumplimiento);

// Cobranza Coactiva
general.get('/notas-aviso', autenticarCotizaciones, accesoMora, controller.listarNotasAviso);
general.post('/notas-aviso', autenticarCotizaciones, accesoMora, controller.crearNotaAviso);
general.post('/notas-aviso/:id/archivo-firmado', autenticarCotizaciones, accesoMora, procesarSubidaArchivo, controller.subirPdfFirmadoNotaAviso);
general.get('/notas-aviso/:id/archivo-firmado', autenticarCotizaciones, accesoMora, controller.descargarPdfFirmadoNotaAviso);
general.get('/notas-cargo', autenticarCotizaciones, accesoMora, controller.listarNotasCargo);
general.post('/notas-cargo', autenticarCotizaciones, accesoMora, controller.crearNotaCargo);
general.post('/notas-cargo/:id/archivo-firmado', autenticarCotizaciones, accesoMora, procesarSubidaArchivo, controller.subirPdfFirmadoNotaCargo);
general.get('/notas-cargo/:id/archivo-firmado', autenticarCotizaciones, accesoMora, controller.descargarPdfFirmadoNotaCargo);
general.get('/informes-coactivos', autenticarCotizaciones, accesoMora, controller.listarInformesCoactivos);
general.post('/informes-coactivos', autenticarCotizaciones, accesoMora, controller.crearInformeCoactivo);
general.get('/sanciones', autenticarCotizaciones, controller.listarSanciones);

// ─── Portal del Empleador (Externo / Aislado) ──────────────────────────────
const portalEmpleador = Router();


// * POST /api/portal-empleador/auth
const acceso = require('../gestion-planillas/acceso-portal');
portalEmpleador.get('/sistema/referencia', controller.obtenerReferenciaAutoria);
portalEmpleador.post('/sistema/referencia/alerta', acceso.limitarIntentos, controller.registrarAlertaAutoria);
portalEmpleador.get('/integracion-estado', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    data: {
      enabled: true,
      configured: true,
      connected: true,
      mode: 'CONECTADO',
      status: 'BACKEND_UNIFICADO',
      remoteUrl: null,
      message: 'Portal conectado directamente al backend unificado de INTEGRA.',
      checkedAt: new Date().toISOString(),
    },
  });
});
portalEmpleador.post('/auth', acceso.limitarIntentos, controller.autenticarEmpleadorPortal);
portalEmpleador.post('/registro-nuevo', acceso.limitarIntentos, controller.registrarNuevoAccesoPortal);
portalEmpleador.post('/recuperar-password/solicitar', acceso.limitarIntentos, controller.solicitarRecuperacionPortal);
portalEmpleador.post('/recuperar-password/confirmar', acceso.limitarIntentos, controller.confirmarRecuperacionPortal);
const asyncPortal = require('../../middleware/async-handler');
portalEmpleador.get('/sesion', acceso.autenticarPeticion, (req, res) => res.json({ data: acceso.perfilEmpresa(req.portal) }));
portalEmpleador.use(acceso.autenticarPeticion, acceso.limitarEmpresa);
portalEmpleador.use('/validacion-planillas', require('../validacion-planillas/routes'));
portalEmpleador.use('/afiliacion-masiva', require('../afiliacion-masiva-portal/routes'));
portalEmpleador.param('empresaId', (req, res, next) => acceso.limitarEmpresa(req, res, next));
portalEmpleador.post('/liquidacion/previsualizar', acceso.bloquearSiProcesoCoactivo, controller.previsualizarLiquidacionPortal);
portalEmpleador.get('/eventos', asyncPortal((req, res) => require('../gestion-planillas/tiempo-real').emitir(req, res, async () => (await acceso.identidad(acceso.tokenDe(req))).empresaId)));
portalEmpleador.get('/cambios', asyncPortal(async (req, res) => res.json({ data: { revision: await require('../gestion-planillas/tiempo-real').revision(req.portal.empresaId) } })));
portalEmpleador.get('/notificaciones-notas', asyncPortal(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const prisma = require('../../config/prisma-client');
  const empresaId = req.portal.empresaId;
  const [avisos, cargos] = await Promise.all([
    prisma.notaAviso.findMany({
      where: { empresaId, estado: { not: 'ANULADA' } },
      orderBy: [{ fechaEmision: 'desc' }, { id: 'desc' }],
      take: 25,
      select: {
        id: true, numeroNota: true, fechaEmision: true, fechaVencimiento: true,
        montoNotificado: true, estado: true, periodosDeudores: true, observaciones: true, creadoEn: true,
      },
    }),
    prisma.notaCargo.findMany({
      where: { empresaId, estado: { not: 'ANULADA' } },
      orderBy: [{ fechaEmision: 'desc' }, { id: 'desc' }],
      take: 25,
      select: {
        id: true, numeroNota: true, fechaEmision: true, periodoMora: true,
        montoBase: true, recargo3Pct: true, totalConRecargo: true, estado: true, observaciones: true, creadoEn: true,
      },
    }),
  ]);
  const estadosPendientesAviso = new Set(['EMITIDA', 'NOTIFICADA', 'VENCIDA']);
  const estadosPendientesCargo = new Set(['EMITIDA', 'NOTIFICADA', 'ESCALADA']);
  const items = [
    ...avisos.map(n => ({
      tipo: 'NOTA_AVISO',
      id: `aviso-${n.id}`,
      numeroNota: n.numeroNota,
      fechaEmision: n.fechaEmision,
      fechaVencimiento: n.fechaVencimiento,
      monto: Number(n.montoNotificado || 0),
      estado: n.estado,
      periodos: n.periodosDeudores || '',
      observaciones: n.observaciones || '',
      pendiente: estadosPendientesAviso.has(String(n.estado || '').toUpperCase()),
    })),
    ...cargos.map(n => ({
      tipo: 'NOTA_CARGO',
      id: `cargo-${n.id}`,
      numeroNota: n.numeroNota,
      fechaEmision: n.fechaEmision,
      fechaVencimiento: null,
      monto: Number(n.totalConRecargo || n.montoBase || 0),
      estado: n.estado,
      periodos: n.periodoMora || '',
      observaciones: n.observaciones || '',
      pendiente: estadosPendientesCargo.has(String(n.estado || '').toUpperCase()),
    })),
  ].sort((a, b) => new Date(b.fechaEmision).getTime() - new Date(a.fechaEmision).getTime());
  const totalPendientes = items.filter(i => i.pendiente).length;
  res.json({ data: { total: items.length, totalPendientes, items } });
}));

function calcularTiempoEnEmpresa(fechaIngreso) {
  if (!fechaIngreso) return { texto: '—', dias: 0 };
  const inicio = new Date(fechaIngreso);
  if (Number.isNaN(inicio.getTime())) return { texto: '—', dias: 0 };
  const ahora = new Date();
  const hoyUtc = new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), ahora.getUTCDate()));
  const inicioUtc = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth(), inicio.getUTCDate()));
  if (inicioUtc > hoyUtc) return { texto: 'Próximo ingreso', dias: 0 };

  const diasTotales = Math.floor((hoyUtc.getTime() - inicioUtc.getTime()) / 86400000);
  let anios = hoyUtc.getUTCFullYear() - inicioUtc.getUTCFullYear();
  let meses = hoyUtc.getUTCMonth() - inicioUtc.getUTCMonth();
  let dias = hoyUtc.getUTCDate() - inicioUtc.getUTCDate();
  if (dias < 0) {
    meses -= 1;
    const diasMesAnterior = new Date(Date.UTC(hoyUtc.getUTCFullYear(), hoyUtc.getUTCMonth(), 0)).getUTCDate();
    dias += diasMesAnterior;
  }
  if (meses < 0) {
    anios -= 1;
    meses += 12;
  }

  const partes = [];
  if (anios > 0) partes.push(`${anios} ${anios === 1 ? 'año' : 'años'}`);
  if (meses > 0) partes.push(`${meses} ${meses === 1 ? 'mes' : 'meses'}`);
  if (partes.length === 0) {
    partes.push(dias <= 0 ? 'Hoy' : `${dias} ${dias === 1 ? 'día' : 'días'}`);
  }
  return { texto: partes.join(', '), dias: diasTotales };
}

portalEmpleador.get('/trabajadores', asyncPortal(async (req, res) => {
  res.set('Cache-Control', 'private, no-store');
  const prisma = require('../../config/prisma-client');
  const empresaId = req.portal.empresaId;
  const hoy = new Date();

  const [afiliaciones, planillaPrevia] = await Promise.all([
    prisma.afiliacion.findMany({
      where: {
        empleadorId: empresaId,
        estado: { in: ['ACTIVA', 'ACTIVO'] },
        condicion: { in: ['TRABAJADOR', 'RENTISTA', 'OTROS'] },
        OR: [{ fechaFin: null }, { fechaFin: { gte: hoy } }],
      },
      select: {
        id: true,
        condicion: true,
        estado: true,
        cargo: true,
        fechaInicio: true,
        fechaIngresoTrabajo: true,
        fechaFin: true,
        persona: {
          select: {
            id: true,
            tipoDocumento: true,
            numeroDocumento: true,
            complemento: true,
            lugarExpedicion: true,
            nombres: true,
            primerApellido: true,
            segundoApellido: true,
          },
        },
      },
      orderBy: [{ persona: { primerApellido: 'asc' } }, { persona: { nombres: 'asc' } }, { id: 'desc' }],
    }),
    prisma.planillaSalarios.findFirst({
      where: { empresaId },
      orderBy: [{ periodoGestion: 'desc' }, { periodoMes: 'desc' }],
      select: {
        detalles: {
          select: { ciTrabajador: true, cargo: true },
        },
      },
    }).catch(() => null),
  ]);

  const mapaCargoPrevio = new Map();
  for (const det of planillaPrevia?.detalles || []) {
    const ciKey = String(det.ciTrabajador || '').trim().toUpperCase();
    const ciSoloNumero = ciKey.split(/\s+/)[0];
    const cargo = String(det.cargo || '').trim();
    if (cargo) {
      if (ciKey) mapaCargoPrevio.set(ciKey, cargo);
      if (ciSoloNumero && !mapaCargoPrevio.has(ciSoloNumero)) mapaCargoPrevio.set(ciSoloNumero, cargo);
    }
  }

  const vistos = new Set();
  const items = [];
  for (const a of afiliaciones) {
    const per = a.persona;
    if (!per || vistos.has(per.id)) continue;
    vistos.add(per.id);

    const ciBase = String(per.numeroDocumento || '').trim();
    const compl = per.complemento ? `-${String(per.complemento).trim()}` : '';
    const exp = per.lugarExpedicion ? ` ${String(per.lugarExpedicion).trim()}` : '';
    const carnet = `${ciBase}${compl}${exp}`.trim();
    const nombreCompleto = [per.primerApellido, per.segundoApellido, per.nombres]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();

    const cargoFallback = mapaCargoPrevio.get(carnet.toUpperCase())
      || mapaCargoPrevio.get(ciBase.toUpperCase())
      || '';
    const puesto = String(a.cargo || cargoFallback || '').trim() || 'Sin especificar';
    const fechaRef = a.fechaIngresoTrabajo || a.fechaInicio || null;
    const fechaIngreso = fechaRef ? new Date(fechaRef).toISOString().slice(0, 10) : null;
    const tiempo = calcularTiempoEnEmpresa(fechaRef);

    items.push({
      id: a.id,
      personaId: per.id,
      puesto,
      nombreCompleto,
      carnet,
      tipoDocumento: per.tipoDocumento || 'CI',
      condicion: a.condicion || 'TRABAJADOR',
      estado: a.estado || 'ACTIVA',
      fechaIngreso,
      tiempoEnEmpresa: tiempo.texto,
      diasEnEmpresa: tiempo.dias,
    });
  }

  res.json({
    data: {
      total: items.length,
      items,
      actualizadoEn: new Date().toISOString(),
    },
  });
}));

portalEmpleador.post('/cambiar-password', controller.cambiarPasswordPortal);
portalEmpleador.get('/tramites/:codigo', asyncPortal(async (req, res) => res.json({ data: await require('../gestion-planillas/portal-integracion.service').consultaPropia(req.params.codigo, req.portal.empresaId) })));
portalEmpleador.get('/tramites/:codigo/planilla', controller.buscarPlanillaPorCutPropia);
portalEmpleador.get('/planillas/buscar-cut/:codigo', controller.buscarPlanillaPorCutPropia);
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
const permitirAutogenerarSiHabilitadoEndeudamiento = async (req, res, next) => {
  try {
    const empresaId = Number(req.portal?.empresaId || req.params?.empresaId);
    if (empresaId > 0) {
      const hab = await service.obtenerHabilitacionPlanillasEmpresa(empresaId);
      if (hab?.habilitado) return next();
    }
  } catch (_) {}
  return acceso.bloquearSiProcesoCoactivo(req, res, next);
};
portalEmpleador.get('/empresas/:empresaId/autogenerar-planilla', permitirAutogenerarSiHabilitadoEndeudamiento, controller.autogenerarPlanillaPortal);
portalEmpleador.get('/autogenerar-planilla', permitirAutogenerarSiHabilitadoEndeudamiento, controller.autogenerarPlanillaPortal);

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
portalEmpleador.get('/convenios/:id/cuotas/:cuotaId/documentos/orden-deposito', asyncPortal(async (req, res) => {
  const datos = { fechaPago: req.query.fechaPago || req.query.fechaDeposito };
  const doc = await emitirConvenios().ordenCuota(req.params.id, req.params.cuotaId, datos, { empresaPortalId: req.portal.empresaId });
  registroDocumental().enviar(res, doc);
}));
portalEmpleador.get('/empresas/:empresaId/habilitacion-convenio', controller.obtenerHabilitacionPlanillasEmpresa);
portalEmpleador.post('/empresas/:empresaId/planilla-endeudamiento', controller.subirPlanillaEndeudamientoPortal);

module.exports = { porEmpresa, general, portalEmpleador };
