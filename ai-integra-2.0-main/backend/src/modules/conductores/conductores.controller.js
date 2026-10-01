const asyncHandler = require('../../middleware/async-handler');
const service = require('./conductores.service');

const listar = asyncHandler(async (req, res) => {
  const { estado, q, disponibles } = req.query;
  res.json({ data: await service.listar({ estado, q, disponibles: disponibles === '1' || disponibles === 'true' }) });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});

const crear = asyncHandler(async (req, res) => {
  const data = await service.crear(req.body || {});
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizar(req.params.id, req.body || {}) });
});

const cambiarEstado = asyncHandler(async (req, res) => {
  res.json({ data: await service.cambiarEstado(req.params.id, (req.body || {}).cnd_estado) });
});

module.exports = { listar, obtener, crear, actualizar, cambiarEstado };
