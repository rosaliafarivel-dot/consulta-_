const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./consentimientos-procedimiento.service');

const listarPorOrigen = asyncHandler(async (req, res) => {
  const { origenTipo, origenId } = req.query || {};
  const data = await service.listarPorOrigen(origenTipo, origenId);
  res.json({ data });
});

const crearConsentimiento = asyncHandler(async (req, res) => {
  const {
    personaId, ci, paciente, origenTipo, origenId,
    procedimientoDescripcion, riesgosExplicados, medicoId,
  } = req.body || {};
  if (!ci || !paciente || !origenTipo || !origenId || !procedimientoDescripcion) {
    throw new ApiError(
      400,
      'datos_invalidos',
      'ci, paciente, origenTipo, origenId y procedimientoDescripcion son requeridos',
    );
  }
  const data = await service.crearConsentimiento({
    personaId, ci, paciente, origenTipo, origenId, procedimientoDescripcion, riesgosExplicados, medicoId,
  });
  res.status(201).json({ data });
});

const otorgarConsentimiento = asyncHandler(async (req, res) => {
  const { ciConfirmacion } = req.body || {};
  if (!ciConfirmacion) {
    throw new ApiError(400, 'ci_requerido', 'Debe reconfirmar el CI del paciente para otorgar el consentimiento');
  }
  const data = await service.otorgarConsentimiento(req.params.id, { ciConfirmacion });
  res.json({ data });
});

const rechazarConsentimiento = asyncHandler(async (req, res) => {
  const data = await service.rechazarConsentimiento(req.params.id);
  res.json({ data });
});

module.exports = {
  listarPorOrigen,
  crearConsentimiento,
  otorgarConsentimiento,
  rechazarConsentimiento,
};
