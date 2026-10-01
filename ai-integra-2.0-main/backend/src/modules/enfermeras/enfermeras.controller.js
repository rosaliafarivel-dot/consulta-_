const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./enfermeras.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { enf_ci, enf_nombre, enf_apellido_paterno, enf_registro_profesional, enf_area } = req.body || {};
  if (!enf_ci || !enf_nombre || !enf_apellido_paterno || !enf_registro_profesional || !enf_area) {
    throw new ApiError(400, 'datos_invalidos', 'enf_ci, enf_nombre, enf_apellido_paterno, enf_registro_profesional y enf_area son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
