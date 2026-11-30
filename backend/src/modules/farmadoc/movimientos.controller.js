const asyncHandler = require('../../middleware/async-handler');
const service = require('./movimientos.service');

const carga = asyncHandler(async (req, res) => res.json({ data: await service.obtenerCarga(req.farmadoc, req.query) }));
const guardar = asyncHandler(async (req, res) => res.json({ data: await service.guardarCarga(req.farmadoc, req.body || {}) }));
const pendientes = asyncHandler(async (req, res) => res.json({ data: await service.listarPendientes() }));
const historial = asyncHandler(async (req, res) => res.json({ data: await service.historial(req.farmadoc, req.query) }));
const detalle = asyncHandler(async (req, res) => res.json({ data: await service.obtenerDetalle(req.farmadoc, req.params.id) }));
const validar = asyncHandler(async (req, res) => res.json({ data: await service.validar(req.farmadoc, req.params.id) }));
const rechazar = asyncHandler(async (req, res) =>
  res.json({ data: await service.rechazar(req.farmadoc, req.params.id, (req.body || {}).comentario) }));

module.exports = { carga, guardar, pendientes, historial, detalle, validar, rechazar };
