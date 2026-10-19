const asyncHandler = require('../../middleware/async-handler');
const service = require('./planillas.service');

const listarPorEmpresa = asyncHandler(async (req, res) => {
  const data = await service.listarPorEmpresa(req.params.empresaId);
  res.json({ data });
});

const obtener = asyncHandler(async (req, res) => {
  const data = await service.obtener(req.params.id);
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const data = await service.crear(req.params.empresaId, req.body || {});
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

const eliminar = asyncHandler(async (req, res) => {
  await service.eliminar(req.params.id);
  res.status(204).end();
});

module.exports = { listarPorEmpresa, obtener, crear, actualizar, eliminar };
