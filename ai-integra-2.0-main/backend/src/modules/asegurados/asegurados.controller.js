const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./asegurados.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { sgr_ci, sgr_nombre, sgr_apellido_paterno, sgr_fecha_nacimiento, sgr_empresa_id } = req.body || {};
  if (!sgr_ci || !sgr_nombre || !sgr_apellido_paterno || !sgr_fecha_nacimiento || !sgr_empresa_id) {
    throw new ApiError(400, 'datos_invalidos', 'sgr_ci, sgr_nombre, sgr_apellido_paterno, sgr_fecha_nacimiento y sgr_empresa_id son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
