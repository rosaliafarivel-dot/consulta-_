const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./historia-clinica.service');

const listarTrazabilidad = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarTrazabilidad() });
});

const obtenerResumenClinico = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerResumenClinico(req.params.personaId) });
});

const crearConsentimiento = asyncHandler(async (req, res) => {
  const { personaId, otorgadoPor, alcance } = req.body || {};
  if (!personaId || !otorgadoPor) {
    throw new ApiError(400, 'datos_invalidos', 'personaId y otorgadoPor son requeridos');
  }
  const data = await service.crearConsentimiento({ personaId, otorgadoPor, alcance });
  res.status(201).json({ data });
});

const obtenerConsentimiento = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerConsentimiento(req.params.id) });
});

const otorgarConsentimiento = asyncHandler(async (req, res) => {
  const { ci } = req.body || {};
  if (!ci) {
    throw new ApiError(400, 'ci_requerido', 'Debe reconfirmar el CI del asegurado para otorgar el acceso');
  }
  const data = await service.actualizarEstadoConsentimiento(req.params.id, 'otorgado', {
    ci,
    usuarioId: req.usuario?.id,
  });
  res.json({ data });
});

const rechazarConsentimiento = asyncHandler(async (req, res) => {
  const data = await service.actualizarEstadoConsentimiento(req.params.id, 'rechazado');
  res.json({ data });
});

module.exports = {
  listarTrazabilidad,
  obtenerResumenClinico,
  crearConsentimiento,
  obtenerConsentimiento,
  otorgarConsentimiento,
  rechazarConsentimiento,
};
