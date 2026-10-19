const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./reservas.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { ci, planificacionId, hora, modalidad, observaciones } = req.body || {};
  if (!ci || !planificacionId || !hora || !modalidad) {
    throw new ApiError(400, 'datos_invalidos', 'ci, planificacionId, hora y modalidad son requeridos');
  }
  const data = await service.crear({ ci, planificacionId, hora, modalidad, observaciones });
  res.status(201).json({ data });
});

const actualizarEstado = asyncHandler(async (req, res) => {
  const { estado, motivoInasistencia, motivoNoAsignada } = req.body || {};
  if (!estado) {
    throw new ApiError(400, 'datos_invalidos', 'estado es requerido');
  }
  const data = await service.actualizarEstado(req.params.id, { estado, motivoInasistencia, motivoNoAsignada });
  res.json({ data });
});

module.exports = { listar, crear, actualizarEstado };
