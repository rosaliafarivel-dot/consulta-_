const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./usuarios.service');

const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar() });
});

const crear = asyncHandler(async (req, res) => {
  const { srs_nombre, srs_apellido, srs_email, srs_usuario, srs_contrasena, srs_rol_id } = req.body || {};
  if (!srs_nombre || !srs_apellido || !srs_email || !srs_usuario || !srs_contrasena || !srs_rol_id) {
    throw new ApiError(400, 'datos_invalidos', 'Faltan campos requeridos para crear el usuario');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

module.exports = { listar, crear, actualizar };
