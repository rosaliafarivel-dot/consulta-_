const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./ausencias.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { aus_medico_id, aus_fecha_desde, aus_fecha_hasta, aus_tipo } = req.body || {};
  if (!aus_medico_id || !aus_fecha_desde || !aus_fecha_hasta || !aus_tipo) {
    throw new ApiError(400, 'datos_invalidos', 'aus_medico_id, aus_fecha_desde, aus_fecha_hasta y aus_tipo son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

const eliminar = asyncHandler(async (req, res) => {
  await service.eliminar(req.params.id);
  res.status(204).send();
});

module.exports = { listar, crear, actualizar, eliminar };
