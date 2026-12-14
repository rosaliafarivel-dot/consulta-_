const { Router } = require('express');
const { randomUUID } = require('crypto');
const asyncHandler = require('../../middleware/async-handler');
const { authJwt, requireRole } = require('../../middleware/auth-jwt');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { evaluarPlazo, fechaBolivia } = require('../../utils/baja');
const router = Router();
const roles = [authJwt, requireRole('admin', 'asuss')];
const RESOLUCION_ASUSS = 'RESOLUCION_ASUSS';
const id = (v, n = 'identificador') => { const r = Number(v); if (!Number.isSafeInteger(r) || r <= 0) throw new ApiError(400, 'datos_invalidos', `El ${n} no es válido`); return r; };
const include = { documentos: {
  where: { tipoDocumento: RESOLUCION_ASUSS }, select: { tipoDocumento: true, numeroDocumento: true },
}, empresa: { select: { id: true, razonSocial: true, nit: true } }, detalles: { include: { persona: { select: { id: true, nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true } } }, orderBy: { id: 'asc' } } };
const afiliacionLaboral = empresaId => ({ empleadorId: empresaId, condicion: 'TRABAJADOR', estado: 'ACTIVA', fechaFin: null });
function conPlazo(lote) {
  const fecha = fechaBolivia.format(lote.procesadoEn ?? new Date());
  return { ...lote, detalles: lote.detalles.map(d => ({
    ...d, fueraDePlazo: evaluarPlazo(d.fechaDesvinculacion, fecha).fueraDePlazo,
  })) };
}
async function obtenerLote(loteId, db = prisma, editable = false) {
  const lote = await db.loteDesvinculacion.findUnique({ where: { id: id(loteId) }, include });
  if (!lote) throw new ApiError(404, 'lote_no_encontrado', 'El lote no existe en esta sucursal');
  if (editable && lote.estado !== 'BORRADOR') throw new ApiError(409, 'lote_no_editable', 'El lote ya no está en borrador');
  return conPlazo(lote);
}
function fechaDesde(valor) {
  const texto = valor instanceof Date ? valor.toISOString().slice(0, 10) : String(valor ?? '');
  const fecha = new Date(texto);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto) || !Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== texto) throw new ApiError(400, 'fecha_invalida', 'Ingrese una fecha de desvinculación válida');
  return fecha;
}
router.get('/', ...roles, asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.empresaId) where.empresaId = id(req.query.empresaId, 'empresa');
  if (req.query.estado) where.estado = String(req.query.estado);
  res.json({ data: (await prisma.loteDesvinculacion.findMany({ where, include, orderBy: { id: 'desc' } })).map(conPlazo) });
}));
router.post('/', ...roles, asyncHandler(async (req, res) => {
  const empresaId = id(req.body?.empresaId, 'empresa');
  if (!await prisma.empresa.findUnique({ where: { id: empresaId } })) throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe');
  const causal = String(req.body?.causalPorDefecto ?? '').trim();
  if (!causal) throw new ApiError(400, 'causal_requerida', 'Indique la causal por defecto');
  const fecha = fechaDesde(req.body?.fechaPorDefecto);
  const numero = `LDV-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`;
  const data = await prisma.loteDesvinculacion.create({ data: { numero, empresaId, causalPorDefecto: causal,
    fechaPorDefecto: fecha, observacion: String(req.body?.observacion ?? '').trim() || null, usuarioId: req.usuario.id,
  }, include });
  res.status(201).json({ data });
}));
router.get('/:id', ...roles, asyncHandler(async (req, res) => res.json({ data: await obtenerLote(req.params.id) })));
router.get('/:id/candidatos', ...roles, asyncHandler(async (req, res) => {
  const lote = await obtenerLote(req.params.id);
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1)), limit = 20;
  const q = String(req.query.q ?? '').trim();
  const where = { afiliaciones: { some: afiliacionLaboral(lote.empresaId) }, id: { notIn: lote.detalles.map(d => d.personaId) } };
  if (q) where.OR = ['nombres', 'primerApellido', 'segundoApellido', 'numeroDocumento'].map(c => ({ [c]: { contains: q, mode: 'insensitive' } }));
  const [items, total] = await Promise.all([
    prisma.persona.findMany({ where, select: { id: true, nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true },
      orderBy: [{ primerApellido: 'asc' }, { id: 'asc' }], take: limit, skip: (page - 1) * limit }), prisma.persona.count({ where }),
  ]);
  res.json({ data: { items, total, page, limit } });
}));
router.post('/:id/detalles', ...roles, asyncHandler(async (req, res) => {
  const ids = [...new Set((Array.isArray(req.body?.personaIds) ? req.body.personaIds : [req.body?.personaId]).map(v => id(v, 'persona')))];
  if (!ids.length || ids.length > 100) throw new ApiError(400, 'seleccion_invalida', 'Seleccione entre 1 y 100 trabajadores');
  const data = await prisma.$transaction(async tx => {
    const lote = await obtenerLote(req.params.id, tx, true);
    const fecha = fechaDesde(req.body?.fechaDesvinculacion || lote.fechaPorDefecto);
    const causal = String(req.body?.causal || lote.causalPorDefecto || '').trim();
    if (!causal) throw new ApiError(400, 'causal_requerida', 'Indique la causal de desvinculación');
    const permitidas = await tx.persona.findMany({ where: { id: { in: ids }, afiliaciones: { some: afiliacionLaboral(lote.empresaId) } }, select: { id: true } });
    if (permitidas.length !== ids.length) throw new ApiError(400, 'trabajador_no_elegible', 'Todos los seleccionados deben tener una afiliación laboral activa en la empresa y sucursal del lote');
    const existentes = new Set(lote.detalles.map(d => d.personaId));
    const nuevas = ids.filter(personaId => !existentes.has(personaId));
    if (!nuevas.length) return lote;
    await tx.detalleLoteDesvinculacion.createMany({ data: nuevas.map(personaId => ({ loteId: lote.id, personaId, causal,
      causalDetalle: String(req.body?.causalDetalle ?? '').trim() || null, fechaDesvinculacion: fecha })) });
    return obtenerLote(lote.id, tx);
  });
  res.status(201).json({ data });
}));
router.patch('/:id/detalles/:detalleId/formulario', ...roles, asyncHandler(async (req,res) => {
  const lote = await obtenerLote(req.params.id, prisma, true);
  const valor = req.body?.numeroFormulario;
  if (typeof valor !== 'string' || valor.trim().length > 80) throw new ApiError(400,'formulario_invalido','Ingrese hasta 80 caracteres');
  const numeroFormulario = valor.trim() || null;
  const cambio = await prisma.detalleLoteDesvinculacion.updateMany({ where: { id:id(req.params.detalleId), loteId:lote.id, lote:{estado:'BORRADOR'} }, data:{numeroFormulario} });
  if (!cambio.count) throw new ApiError(409,'detalle_no_editable','El trabajador ya no pertenece a un borrador editable');
  res.json({data:{numeroFormulario}});
}));
router.delete('/:id/detalles/:detalleId', ...roles, asyncHandler(async (req, res) => {
  const lote = await obtenerLote(req.params.id, prisma, true);
  const detalle = lote.detalles.find(d => d.id === id(req.params.detalleId, 'detalle'));
  if (!detalle) throw new ApiError(404, 'detalle_no_encontrado', 'El trabajador no figura en este lote');
  await prisma.detalleLoteDesvinculacion.delete({ where: { id: detalle.id } });
  res.status(204).end();
}));
router.post('/:id/revisar', ...roles, asyncHandler(async (req, res) => {
  const lote = await obtenerLote(req.params.id);
  const vigentes = await prisma.persona.findMany({ where: { id: { in: lote.detalles.map(d => d.personaId) }, afiliaciones: { some: afiliacionLaboral(lote.empresaId) } }, select: { id: true } });
  const validas = new Set(vigentes.map(p => p.id));
  const advertencias = lote.detalles.filter(d => !validas.has(d.personaId) || !d.causal).map(d => ({ detalleId: d.id, mensaje: 'La afiliación laboral ya no está activa en esta empresa o faltan datos' }));
  res.json({ data: { lote, listoParaProcesar: lote.estado === 'BORRADOR' && lote.detalles.length > 0 && !advertencias.length, advertencias } });
}));
module.exports = router;
