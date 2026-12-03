const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./establecimientos.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar({ paraLogin: req.query.paraLogin === 'true' });
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { stb_nombre, stb_tipo, stb_departamento, stb_ciudad, stb_direccion, stb_telefono, stb_nivel, stb_ente_gestor } = req.body || {};
  if (!stb_nombre || !stb_tipo || !stb_departamento || !stb_ciudad || !stb_direccion || !stb_telefono || !stb_nivel || !stb_ente_gestor) {
    throw new ApiError(400, 'datos_invalidos', 'stb_nombre, stb_tipo, stb_departamento, stb_ciudad, stb_direccion, stb_telefono, stb_nivel y stb_ente_gestor son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
