const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./prescripciones.service');

const listar = asyncHandler(async (req, res) => {
  const { pacienteId, reservaId, reservaIds } = req.query;
  const data = await service.listar({ pacienteId, reservaId, reservaIds });
  res.json({ data });
});

const buscarPorCodigo = asyncHandler(async (req, res) => {
  const data = await service.buscarPorCodigo(req.params.codigo);
  res.json({ data });
});

const emitir = asyncHandler(async (req, res) => {
  const { prs_paciente_nombre, prs_medico_nombre, prs_items } = req.body || {};
  if (!prs_paciente_nombre || !prs_medico_nombre) {
    throw new ApiError(400, 'datos_invalidos', 'prs_paciente_nombre y prs_medico_nombre son requeridos');
  }
  const data = await service.emitir({ ...req.body, prs_items });
  res.status(201).json({ data });
});

const marcarDispensada = asyncHandler(async (req, res) => {
  const data = await service.marcarDispensada(req.params.id);
  res.json({ data });
});

module.exports = { listar, buscarPorCodigo, emitir, marcarDispensada };
