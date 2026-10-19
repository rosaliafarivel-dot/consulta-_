const asyncHandler = require('../../middleware/async-handler');
const service = require('./inventarios.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

module.exports = { listar };
