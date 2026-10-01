const asyncHandler = require('../../middleware/async-handler');
const service = require('./roles.service');

const listar = asyncHandler(async (req, res) => res.json({ data: await service.listar() }));
const guardar = asyncHandler(async (req, res) => res.json({ data: await service.guardar(req.params.rolId, req.body || {}) }));

module.exports = { listar, guardar };
