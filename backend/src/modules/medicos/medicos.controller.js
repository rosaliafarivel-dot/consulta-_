const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./medicos.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { mdc_ci, mdc_nombre, mdc_apellido_paterno, mdc_registro_profesional, mdc_especialidad_id } = req.body || {};
  if (!mdc_ci || !mdc_nombre || !mdc_apellido_paterno || !mdc_registro_profesional || !mdc_especialidad_id) {
    throw new ApiError(400, 'datos_invalidos', 'mdc_ci, mdc_nombre, mdc_apellido_paterno, mdc_registro_profesional y mdc_especialidad_id son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
