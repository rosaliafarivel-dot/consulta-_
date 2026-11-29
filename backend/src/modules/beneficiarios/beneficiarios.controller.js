const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./beneficiarios.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { bnf_asegurado_id, bnf_ci, bnf_nombre, bnf_apellido_paterno, bnf_fecha_nacimiento, bnf_relacion_familiar } = req.body || {};
  if (!bnf_asegurado_id || !bnf_ci || !bnf_nombre || !bnf_apellido_paterno || !bnf_fecha_nacimiento || !bnf_relacion_familiar) {
    throw new ApiError(400, 'datos_invalidos', 'bnf_asegurado_id, bnf_ci, bnf_nombre, bnf_apellido_paterno, bnf_fecha_nacimiento y bnf_relacion_familiar son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
