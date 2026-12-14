const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./notas-consulta.service');

const crear = asyncHandler(async (req, res) => {
  const {
    pacienteId, reservaId,
    subjetivo, objetivo, analisis, plan, diagnosticoId, diagnosticoTipo, indicaciones,
    peso, talla, perimetroCefalico, temperatura, presionArterial, saturacion,
    frecuenciaCardiaca, frecuenciaRespiratoria, observaciones,
  } = req.body || {};

  const tieneSoap = subjetivo || objetivo || analisis || plan;
  const tieneVitales = peso != null || talla != null || perimetroCefalico != null ||
    temperatura != null || presionArterial || saturacion != null ||
    frecuenciaCardiaca != null || frecuenciaRespiratoria != null;

  if (!tieneSoap && !tieneVitales) {
    throw new ApiError(400, 'datos_invalidos', 'La nota debe incluir al menos un campo clínico (SOAP o signos vitales)');
  }

  const data = await service.crear({
    pacienteId, reservaId,
    subjetivo, objetivo, analisis, plan, diagnosticoId, diagnosticoTipo, indicaciones,
    peso, talla, perimetroCefalico, temperatura, presionArterial, saturacion,
    frecuenciaCardiaca, frecuenciaRespiratoria, observaciones,
  });
  res.status(201).json({ data });
});

const listar = asyncHandler(async (req, res) => {
  const { pacienteId, reservaId, reservaIds } = req.query;
  res.json({ data: await service.listar({ pacienteId, reservaId, reservaIds }) });
});

module.exports = {
  crear,
  listar,
};
