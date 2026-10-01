const asyncHandler = require('../../middleware/async-handler');
const service = require('./farmacia.service');

const obtenerReporte = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerReporte() });
});

module.exports = { obtenerReporte };
