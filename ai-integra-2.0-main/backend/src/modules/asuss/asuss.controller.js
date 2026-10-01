const asyncHandler = require('../../middleware/async-handler');
const service = require('./asuss.service');

const listarIndicadores = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarIndicadores() });
});

const listarAuditoria = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarAuditoria() });
});

const listarReportes = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarReportes() });
});

module.exports = { listarIndicadores, listarAuditoria, listarReportes };
