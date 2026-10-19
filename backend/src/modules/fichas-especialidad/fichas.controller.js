const asyncHandler = require('../../middleware/async-handler');
const service = require('./fichas.service');

const listar = asyncHandler(async (req, res) => {
  const { personaId, ci } = req.query || {};
  res.json({ data: await service.listar(req.params.tipo, { personaId, ci }) });
});

const crear = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crear(req.params.tipo, req.body || {}) });
});

module.exports = { listar, crear };
