const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./permisos.service');

const alternar = asyncHandler(async (req, res) => {
  const { moduloId, rolId } = req.body || {};
  if (!moduloId || !rolId) {
    throw new ApiError(400, 'datos_invalidos', 'moduloId y rolId son requeridos');
  }
  const data = await service.alternarPermiso({ moduloId, rolId });
  res.json({ data });
});

module.exports = { alternar };
