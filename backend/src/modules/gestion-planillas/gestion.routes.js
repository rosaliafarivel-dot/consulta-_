const { Router } = require('express');
const { z } = require('zod');
const { authJwt } = require('../../middleware/auth-jwt');
const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const s = require('./gestion.service');
const router = Router();
router.use(authJwt);
const consulta = z.object({
  q: z.string().max(160).optional(), codigo: z.string().max(120).optional(),
  empresaId: z.string().regex(/^\d+$/).optional(), pagina: z.string().regex(/^\d+$/).optional(),
  categoria: z.enum(['todos', 'dentro', 'mora']).optional(), orden: z.enum(['asc', 'desc']).optional(),
  fechas: z.enum(['todas', 'hoy', 'semana', 'mes', 'rango']).optional(),
  desde: z.string().max(10).optional(), hasta: z.string().max(10).optional(), periodo: z.string().max(7).optional(),
  estado: z.enum(['BORRADOR', 'PENDIENTE', 'PRESENTADA', 'OBSERVADA', 'APROBADA', 'RECHAZADA']).optional(),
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
const verificacion = z.object({ revision, tipo: z.enum(['COT01', 'PLANILLAS', 'LIQUIDACION', 'PAGO', 'GESTORA', 'PAGO_GESTORA']),
  verificado: z.boolean(), faltante: z.boolean().optional(), inconsistencia: z.boolean().optional(), observaciones: z.string().max(2000).optional(),
  instancia: instancia.optional(), accion: z.enum(['AGREGAR', 'RETIRAR', 'REVISAR']).optional(), presentado: z.boolean().optional(), archivoId: z.uuid().nullable().optional(),
  confirmarRetiro: z.boolean().optional(),
  pago: z.object({ banco: z.string().max(120).optional(), comprobante: z.string().trim().max(120), fechaPago: z.string().optional(), fechaPresencial: z.string().optional(), monto: z.string().optional() }).optional() });
const excepcional = z.object({ revision, excepcional: z.boolean(), justificacion: z.string().max(3000), confirmarArchivo: z.boolean().optional() });
const consultaComprobante = z.object({ tipo: z.enum(['PAGO', 'PAGO_GESTORA']), instancia, comprobante: z.string().trim().max(120) });
const decision = z.object({ revision: z.number().int().nonnegative(), tipo: z.enum(['APROBADA', 'RECHAZADA']), motivo: z.string().max(3000), confirmado: z.literal(true), claveOperacion: z.string().min(16).max(80) });
router.get('/eventos', asyncHandler(async (req, res) => require('./tiempo-real').emitir(req, res, async () => { require('jsonwebtoken').verify(require('./acceso-portal').tokenDe(req), require('../../config/env').jwtSecret); await s.actor(req.usuario); return null; })));
router.get('/cambios', json(async r => { await s.actor(r.usuario); return { revision: await require('./tiempo-real').revision() }; }));
router.get('/sesion', json(async r => { const actor = await s.actor(r.usuario); const historico = await require('./recepcion').sincronizarHistorico(r.usuario); return { ...actor, historico }; }));
router.get('/declaraciones', json(r => s.listar(r.query, r.usuario)));
router.get('/empresas', json(r => s.empresas(r.query.q, r.usuario)));
router.get('/buscar', json(r => s.buscar(r.query.codigo || '', r.usuario)));
router.post('/sincronizar', json(r => require('./recepcion').sincronizarHistorico(r.usuario)));
router.get('/:id', json(r => s.detalle(r.params.id, r.usuario)));
router.get('/:id/auditoria', json(r => s.auditoria(r.params.id, r.query.pagina, r.usuario)));
router.get('/:id/historial', json(r => s.historial(r.params.id, r.query.pagina, r.usuario)));
router.get('/:id/documentos-portal', json(r => s.documentosPortal(r.params.id, r.usuario)));
router.post('/:id/verificaciones', validar(verificacion), json(r => s.verificar(r.params.id, r.body, r.usuario)));
router.post('/:id/caso-excepcional', validar(excepcional), json(r => s.cambiarExcepcional(r.params.id, r.body, r.usuario)));
router.post('/:id/disponibilidad-comprobante', validar(consultaComprobante), json(r => s.consultarComprobante(r.params.id, r.body, r.usuario)));
router.post('/:id/decision', validar(decision), json(r => s.decidir(r.params.id, r.body, r.usuario)));
router.get('/:id/documentos/:archivoId', asyncHandler(async (req, res) => {
  const a = await s.archivo(req.params.id, req.params.archivoId, req.usuario);
  res.set('Content-Security-Policy', "default-src 'none'; sandbox");
  res.set('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(a.nombre)}`);
  res.type(a.mime).send(a.contenido);
}));
router.post('/:id/recibo', asyncHandler(async (req, res) => {
  const r = await s.recuperarRecibo(req.params.id, req.usuario);
  res.set('Content-Disposition', `inline; filename="${r.numero}.pdf"`);
  res.type('application/pdf').send(r.contenido);
}));
router.get('/:id/recibo.xlsx', asyncHandler(async (req, res) => {
  const r = await s.recuperarRecibo(req.params.id, req.usuario, false, 'xlsx');
  res.set('Content-Disposition', `attachment; filename="${r.numero}.xlsx"`);
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(r.contenido);
}));
router.get('/:id/complementaria', asyncHandler(async (req, res) => {
  const r = await s.recuperarRecibo(req.params.id, req.usuario, true);
  res.set('Content-Disposition', `inline; filename="${r.numero}.pdf"`);
  res.type('application/pdf').send(r.contenido);
}));
module.exports = router;
