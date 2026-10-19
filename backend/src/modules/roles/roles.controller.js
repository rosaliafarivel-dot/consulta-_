const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./roles.service');

const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar() });
});

const crear = asyncHandler(async (req, res) => {
  const { rls_nombre, rls_codigo } = req.body || {};
  if (!rls_nombre || !rls_codigo) {
    throw new ApiError(400, 'datos_invalidos', 'rls_nombre y rls_codigo son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
