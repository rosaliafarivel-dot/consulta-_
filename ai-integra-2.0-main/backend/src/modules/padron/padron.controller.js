const asyncHandler = require('../../middleware/async-handler');
const service = require('./padron.service');

const totales = asyncHandler(async (req, res) => {
  res.json({ data: await service.calcularTotales() });
});

const enviar = asyncHandler(async (req, res) => {
  res.json({ data: await service.enviarAMonitor() });
});

const ultima = asyncHandler(async (req, res) => {
  res.json({ data: await service.ultimaDeclaracion() });
});

module.exports = { totales, enviar, ultima };
