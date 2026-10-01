const asyncHandler = require('../../middleware/async-handler');
const service = require('./talleres-vehiculo.service');

const listar = asyncHandler(async (req, res) => {
  const { estado, activos } = req.query;
  res.json({ data: await service.listar({ estado, activos: activos === '1' || activos === 'true' }) });
});
const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});
const crear = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crear(req.body || {}) });
});
const actualizar = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizar(req.params.id, req.body || {}) });
});

module.exports = { listar, obtener, crear, actualizar };
