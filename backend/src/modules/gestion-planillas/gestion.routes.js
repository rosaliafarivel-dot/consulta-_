const { Router } = require('express');
const multer = require('multer');
const { z } = require('zod/v4');
const { autenticarCotizaciones } = require('../cotizaciones/acceso-interno');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const s = require('./gestion.service');
const operaciones = require('./operaciones');
const router = Router();
router.use(autenticarCotizaciones);
const consulta = z.object({
  q: z.string().max(160).optional(), codigo: z.string().max(120).optional(),
  empresaId: z.string().regex(/^\d+$/).optional(), pagina: z.string().regex(/^\d+$/).optional(),
  ambito: z.enum(['seguimiento', 'revision']).optional(), gestion: z.string().regex(/^\d{4}$/).optional(),
  categoria: z.enum(['todos', 'dentro', 'mora', 'por-revisar', 'en-revision', 'observadas']).optional(),
  orden: z.enum(['asc', 'desc', 'institucion-asc', 'institucion-desc', 'periodo-asc', 'periodo-desc']).optional(),
  fechas: z.enum(['todas', 'hoy', 'semana', 'mes', 'rango']).optional(),
  desde: z.string().max(10).optional(), hasta: z.string().max(10).optional(), periodo: z.string().max(7).optional(),
  estado: z.enum(['BORRADOR', 'PENDIENTE', 'PRESENTADA', 'OBSERVADA', 'APROBADA', 'RECHAZADA']).optional(),
  tipoEmpleador: z.enum(['PUBLICO', 'PRIVADO']).optional(),
  operacionId: z.uuid().optional(),
}).strict();
router.use((req, res, next) => {
  if (!consulta.safeParse(req.query).success) return next(new ApiError(400, 'filtros_invalidos', 'Los filtros de consulta no son válidos.'));
  next();
});
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
const json = fn => asyncHandler(async (req, res) => res.json({ data: await fn(req) }));
const validar = esquema => (req, res, next) => {
  const resultado = esquema.safeParse(req.body);
  if (!resultado.success) return next(new ApiError(400, 'datos_invalidos', 'Revise los datos obligatorios y la longitud de las observaciones.'));
  req.body = resultado.data; next();
};
const revision = z.number().int().nonnegative();
const instancia = z.union([z.literal('principal'), z.uuid()]);
const operacionId = z.uuid().optional();
const subirEvidencia = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 1 } }).single('archivo');
const verificacion = z.object({ revision, tipo: z.enum(['COT01', 'PLANILLAS', 'LIQUIDACION', 'PAGO', 'GESTORA', 'PAGO_GESTORA']),
  verificado: z.boolean(), faltante: z.boolean().optional(), inconsistencia: z.boolean().optional(), observaciones: z.string().max(2000).optional(),
  instancia: instancia.optional(), accion: z.enum(['AGREGAR', 'RETIRAR', 'REVISAR']).optional(), presentado: z.boolean().optional(), archivoId: z.uuid().nullable().optional(),
  confirmarRetiro: z.boolean().optional(), operacionId,
  pago: z.object({ banco: z.string().max(120).optional(), comprobante: z.string().trim().max(120), fechaPago: z.string().optional(), fechaPresencial: z.string().optional(), monto: z.string().optional() }).optional() });
const excepcional = z.object({ revision, excepcional: z.boolean(), justificacion: z.string().max(3000), confirmarArchivo: z.boolean().optional(), operacionId });
const consultaComprobante = z.object({ tipo: z.enum(['PAGO', 'PAGO_GESTORA']), instancia, comprobante: z.string().trim().max(120), operacionId });
const decision = z.object({ revision: z.number().int().nonnegative(), tipo: z.enum(['APROBADA', 'RECHAZADA', 'OBSERVADA']), motivo: z.string().max(3000), confirmado: z.literal(true), claveOperacion: z.string().min(16).max(80), revisionRecibos: z.string().regex(/^[a-f0-9]{64}$/).optional() });
router.get('/eventos', asyncHandler(async (req, res) => require('./tiempo-real').emitir(req, res, async () => { require('jsonwebtoken').verify(require('./acceso-portal').tokenDe(req), require('../../config/env').jwtSecret); await s.actor(req.usuario); return null; })));
router.get('/cambios', json(async r => { await s.actor(r.usuario); return { revision: await require('./tiempo-real').revision() }; }));
router.get('/sesion', json(async r => { const actor = await s.actor(r.usuario); const historico = await require('./recepcion').sincronizarHistorico(r.usuario); return { ...actor, historico }; }));
router.get('/declaraciones', json(r => s.listar(r.query, r.usuario)));
router.get('/rechazadas', json(r => s.listarRechazadas(r.query, r.usuario)));
router.get('/empresas', json(r => s.empresas(r.query.q, r.usuario)));
router.get('/buscar', json(r => s.buscar(r.query.codigo || '', r.usuario, true)));
router.post('/sincronizar', json(r => require('./recepcion').sincronizarHistorico(r.usuario)));
const importe = z.number().nonnegative().refine(n => Math.abs(n * 100 - Math.round(n * 100)) < 1e-5);
const recepcion = z.strictObject({
  empresaId: z.number().int().positive(),
  periodoGestion: z.number().int(),
  periodoMes: z.number().int().min(1).max(12),
  fechaPresentacion: z.iso.date(),
  tipoPlanilla: z.enum(['ACTIVO_10', 'PASIVO_3', 'DIFERENCIA_SMN']),
  codigo: z.string().trim().toUpperCase().max(80).regex(/^[A-Z0-9]+(-[A-Z0-9]+)*$/),
  lineas: z.array(z.strictObject({
    ciTrabajador: z.string().trim().min(1).max(40),
    nombreTrabajador: z.string().trim().min(1).max(160),
    cargo: z.string().trim().max(120).optional(),
    haberBasico: importe,
    totalGanado: importe,
  })).min(1)
});
router.post('/recepcion', validar(recepcion), json(async req => {
  await s.actor(req.usuario, true);
  const { empresaId, codigo, ...datos } = req.body;
  if (datos.fechaPresentacion > require('./reglas').diaBolivia()) {
    throw new ApiError(400, 'fecha_futura', 'La presentación no puede ser posterior a hoy.');
  }
  if (datos.periodoGestion * 100 + datos.periodoMes > Number(datos.fechaPresentacion.slice(0, 7).replace('-', ''))) {
    throw new ApiError(400, 'periodo_futuro', 'El período no puede ser posterior a la presentación.');
  }
  const documentos = datos.lineas.map(l => l.ciTrabajador.toUpperCase());
  if (new Set(documentos).size !== documentos.length) {
    throw new ApiError(400, 'trabajador_duplicado', 'Hay documentos de trabajador repetidos en la planilla.');
  }
  return require('../cotizaciones/cotizaciones.service').crearPlanilla(empresaId, datos, req, codigo);
}));
const ids = z.array(z.uuid());
router.post('/seleccion', validar(z.object({ empresaId: z.number().int().positive().max(2147483647), ids })), json(r => operaciones.consultarSeleccion(r.body.empresaId, r.body.ids, r.usuario)));
router.post('/operaciones', validar(z.object({ ids: ids.min(1) })), json(r => operaciones.abrir(r.body.ids, r.usuario)));
router.get('/operaciones/:id', json(r => operaciones.detalle(r.params.id, r.usuario)));
router.post('/operaciones/:id/recibos/vista-previa', validar(z.object({ revision })), json(r => operaciones.previsualizarRecibos(r.params.id, r.body.revision, r.usuario)));
router.get('/operaciones/:id/representantes/historial', json(r => operaciones.historialPagadores(r.params.id, r.usuario)));
router.get('/operaciones/:id/recibos/:uuid', asyncHandler(async (req, res) => {
  const documento = await operaciones.archivoReciboInstitucional(req.params.id, req.params.uuid, req.usuario);
  require('../trazabilidad-documental/documentos.service').enviar(res, documento);
}));
router.put('/operaciones/:id/periodos', validar(z.object({ ids, revision, confirmarArchivo: z.boolean().optional() })), json(r => operaciones.ajustar(r.params.id, r.body, r.usuario)));
router.post('/operaciones/:id/disponibilidad', validar(z.object({ id: z.uuid(), numero: z.string().trim().max(120) })), json(r => operaciones.disponibilidad(r.params.id, r.body, r.usuario)));
router.post('/operaciones/:id/comprobantes', validar(z.object({ revision, id: z.uuid().optional(),
  accion: z.enum(['AGREGAR', 'BORRADOR', 'ACEPTAR', 'RECHAZAR', 'RETIRAR']), numero: z.string().max(120).optional(),
  monto: z.string().max(25).optional(), fechaPago: z.string().max(10).optional(),
  motivo: z.string().max(2000).optional(), evidencia: z.uuid().nullable().optional() })), json(r => operaciones.comprobante(r.params.id, r.body, r.usuario)));
router.post('/operaciones/:id/decision', validar(decision), json(r => operaciones.decidir(r.params.id, r.body, r.usuario)));
router.post('/operaciones/:id/comprobantes/:comprobanteId/evidencia',
  asyncHandler(async (req, _res, next) => { await s.actor(req.usuario, true); next(); }), subirEvidencia,
  validar(z.object({ revision: z.coerce.number().int().nonnegative() })), json(r => operaciones.adjuntarEvidencia(r.params.id, r.params.comprobanteId, r.body.revision, r.file, r.usuario)));
router.get('/operaciones/:id/comprobantes/:comprobanteId/evidencia', asyncHandler(async (req, res) => {
  const a = await operaciones.evidencia(req.params.id, req.params.comprobanteId, req.usuario);
  require('../trazabilidad-documental/control-emision').autorizarPdf(res, 'RECIBIDO');
  res.set('Content-Security-Policy', "default-src 'none'; sandbox");
  res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(a.nombre)}`);
  res.type(a.mime).send(a.contenido);
}));
router.get('/:id', json(r => s.detalle(r.params.id, r.usuario, true)));
router.get('/:id/auditoria', json(r => s.auditoria(r.params.id, r.query.pagina, r.usuario)));
router.get('/:id/historial', json(r => s.historial(r.params.id, r.query.pagina, r.usuario)));
router.get('/:id/rechazadas', json(r => s.historialRechazadas(r.params.id, r.usuario)));
router.get('/:id/documentos-portal', json(r => s.documentosPortal(r.params.id, r.usuario, r.query)));
router.get('/:id/sigep/original', asyncHandler(async (req, res) => {
  const a = await s.archivoSigepOriginal(req.params.id, req.usuario, req.query);
  res.set('Cache-Control', 'no-store');
  res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(a.nombre)}`);
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(a.contenido);
}));
router.get('/:id/sigep/convalidada', asyncHandler(async (req, res) => {
  const a = await s.archivoSigepConvalidado(req.params.id, req.usuario, req.query);
  res.set('Cache-Control', 'no-store');
  res.set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(a.nombre)}`);
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(a.contenido);
}));
router.post('/:id/documentos-portal/:tipo', asyncHandler(async (req, res) => {
  const pdf = await require('../trazabilidad-documental/portal').institucional(req.params.id, req.params.tipo, req.usuario, req.query);
  require('../trazabilidad-documental/documentos.service').enviar(res, pdf);
}));
router.post('/:id/verificaciones', validar(verificacion), json(r => s.verificar(r.params.id, r.body, r.usuario, true)));
router.post('/:id/caso-excepcional', validar(excepcional), json(r => s.cambiarExcepcional(r.params.id, r.body, r.usuario, true)));
router.post('/:id/disponibilidad-comprobante', validar(consultaComprobante), json(r => s.consultarComprobante(r.params.id, r.body, r.usuario, true)));
router.post('/:id/recibos-institucionales/vista-previa', validar(z.object({ revision })), json(r => s.previsualizarRecibosIndividual(r.params.id, r.body.revision, r.usuario)));
router.get('/:id/recibos-institucionales/:uuid', asyncHandler(async (req, res) => {
  const documento = await s.archivoReciboInstitucionalIndividual(req.params.id, req.params.uuid, req.usuario);
  require('../trazabilidad-documental/documentos.service').enviar(res, documento);
}));
router.post('/:id/decision', validar(decision), json(r => s.decidir(r.params.id, r.body, r.usuario, true)));
router.get('/:id/documentos/:archivoId', asyncHandler(async (req, res) => {
  const a = await s.archivo(req.params.id, req.params.archivoId, req.usuario, req.query);
  require('../trazabilidad-documental/control-emision').autorizarPdf(res, 'RECIBIDO');
  res.set('Content-Security-Policy', "default-src 'none'; sandbox");
  res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(a.nombre)}`);
  res.type(a.mime).send(a.contenido);
}));
router.post('/:id/recibo', asyncHandler(async (req, res) => {
  const r = await s.recuperarRecibo(req.params.id, req.usuario);
  require('./recibos').enviarRecibo(res, r);
}));
router.get('/:id/recibo.xlsx', asyncHandler(async (req, res) => {
  const r = await s.recuperarRecibo(req.params.id, req.usuario, false, 'xlsx');
  res.set('Content-Disposition', `attachment; filename="${r.numero}.xlsx"`);
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(r.contenido);
}));
router.get('/:id/complementaria', asyncHandler(async (req, res) => {
  const r = await s.recuperarRecibo(req.params.id, req.usuario, true);
  require('./recibos').enviarRecibo(res, r);
}));
module.exports = router;
