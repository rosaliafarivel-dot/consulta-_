const asyncHandler = require('../../middleware/async-handler');
const service = require('./validacion-identidad.service');

const validar = asyncHandler(async (req, res) => {
  res.json({ data: await service.validarPersona(req.params.personaId, req.body || {}, req) });
});

const historial = asyncHandler(async (req, res) => {
  res.json({ data: await service.historialDe(req.params.personaId) });
});

const saneamiento = asyncHandler(async (req, res) => {
  res.json({ data: await service.colaSaneamiento(req.query) });
});

module.exports = { validar, historial, saneamiento };
