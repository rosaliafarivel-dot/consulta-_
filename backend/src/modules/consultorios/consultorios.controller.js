const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./consultorios.service');

const listar = asyncHandler(async (req, res) => {
  const { especialidadId } = req.query;
  const data = await service.listar({ especialidadId });
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { cns_nombre, cns_numero, cns_especialidad_id } = req.body || {};
  if (!cns_nombre || !cns_numero || !cns_especialidad_id) {
    throw new ApiError(400, 'datos_invalidos', 'cns_nombre, cns_numero y cns_especialidad_id son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const { cns_nombre, cns_numero, cns_especialidad_id } = req.body || {};
  if (!cns_nombre || !cns_numero || !cns_especialidad_id) {
    throw new ApiError(400, 'datos_invalidos', 'cns_nombre, cns_numero y cns_especialidad_id son requeridos');
  }
  const data = await service.actualizar(req.params.id, req.body);
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
