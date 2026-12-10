const asyncHandler = require('../../middleware/async-handler');
const service = require('./conductores.service');

const listar = asyncHandler(async (req, res) => {
  const { estado, q, disponibles } = req.query;
  res.json({ data: await service.listar({ estado, q, disponibles: disponibles === '1' || disponibles === 'true' }) });
});

const listarCuentasChofer = asyncHandler(async (req, res) => {
  const sedeId = req.sedeOperacionId ?? req.usuario.establecimientoId;
  const conductorId = req.query.conductorId ? Number(req.query.conductorId) : undefined;
  res.json({ data: await service.listarCuentasChofer({ sedeId, conductorId }) });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});

const crear = asyncHandler(async (req, res) => {
  const data = await service.crear(req.body || {}, { sedeId: req.sedeOperacionId ?? req.usuario.establecimientoId });
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizar(req.params.id, req.body || {}, { sedeId: req.sedeOperacionId ?? req.usuario.establecimientoId }) });
});

const cambiarEstado = asyncHandler(async (req, res) => {
  res.json({ data: await service.cambiarEstado(req.params.id, (req.body || {}).cnd_estado) });
});

module.exports = { listar, listarCuentasChofer, obtener, crear, actualizar, cambiarEstado };
