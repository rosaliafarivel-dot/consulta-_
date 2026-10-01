const asyncHandler = require('../../middleware/async-handler');
const service = require('./proveedores.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar({ incluirInactivos: req.query.inactivos === '1' });
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const data = await service.crear(req.body || {});
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
