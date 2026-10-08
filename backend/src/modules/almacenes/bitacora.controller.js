const asyncHandler = require('../../middleware/async-handler');
const service = require('./bitacora.service');

const listar = asyncHandler(async (req, res) => {
  res.json(await service.listar(req.query));
});

const filtros = asyncHandler(async (req, res) => {
  res.json({ data: await service.filtros() });
});

module.exports = { listar, filtros };
