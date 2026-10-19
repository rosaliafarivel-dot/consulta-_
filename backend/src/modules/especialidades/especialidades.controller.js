const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./especialidades.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { spc_nombre, spc_duracion_consulta } = req.body || {};
  if (!spc_nombre || !spc_duracion_consulta) {
    throw new ApiError(400, 'datos_invalidos', 'spc_nombre y spc_duracion_consulta son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
