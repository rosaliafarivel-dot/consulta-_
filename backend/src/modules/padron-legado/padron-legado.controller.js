const asyncHandler = require('../../middleware/async-handler');
const service = require('./padron-legado.service');

const resumen = asyncHandler(async (req, res) => {
  res.json({ data: await service.resumen() });
});

const rechazadas = asyncHandler(async (req, res) => {
  const { motivo, q, page, limit } = req.query;
  res.json({ data: await service.listarRechazadas({ motivo, q, page, limit }) });
});

const dePersona = asyncHandler(async (req, res) => {
  res.json({ data: await service.dePersona(req.params.personaId) });
});

module.exports = { resumen, rechazadas, dePersona };
