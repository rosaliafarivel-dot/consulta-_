const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./reservas.service');

const listar = asyncHandler(async (req, res) => {
  const { desde, hasta } = req.query;
  const data = await service.listar({ desde, hasta });
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { personaId, ci, planificacionId, hora, modalidad, observaciones, referenciaInterconsultaId } = req.body || {};
  if ((!ci && !personaId) || !planificacionId || !hora || !modalidad) {
    throw new ApiError(400, 'datos_invalidos', 'Identifica al paciente e indica planificacionId, hora y modalidad');
  }
  const data = await service.crear({ personaId, ci, planificacionId, hora, modalidad, observaciones, referenciaInterconsultaId });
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

const reprogramar = asyncHandler(async (req, res) => {
  const { planificacionId, hora } = req.body || {};
  if (!planificacionId || !hora) {
    throw new ApiError(400, 'datos_invalidos', 'planificacionId y hora son requeridos');
  }
  const data = await service.reprogramar(req.params.id, { planificacionId, hora });
  res.json({ data });
});

module.exports = { listar, crear, actualizarEstado, reprogramar };
