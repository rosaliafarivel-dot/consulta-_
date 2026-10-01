const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./epidemiologia.service');

const listarCatalogo = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarCatalogoEnfermedades() });
});

const crearCatalogo = asyncHandler(async (req, res) => {
  const { codigoCie10, nombre, tipoNotificacion } = req.body || {};
  const data = await service.crearEnfermedadNotificable({ codigoCie10, nombre, tipoNotificacion });
  res.status(201).json({ data });
});

const actualizarCatalogo = asyncHandler(async (req, res) => {
  const data = await service.actualizarEnfermedadNotificable(req.params.id, req.body || {});
  res.json({ data });
});

const listarNotificaciones = asyncHandler(async (req, res) => {
  const { ci, estado } = req.query || {};
  const data = await service.listarNotificaciones({ ci, estado });
  res.json({ data });
});

const crearNotificacion = asyncHandler(async (req, res) => {
  const data = await service.crearNotificacion(req.body || {});
  res.status(201).json({ data });
});

const actualizarEstadoNotificacion = asyncHandler(async (req, res) => {
  const { estado } = req.body || {};
  if (!estado) {
    throw new ApiError(400, 'datos_invalidos', 'estado es requerido');
  }
  const data = await service.actualizarEstadoNotificacion(req.params.id, estado);
  res.json({ data });
});

module.exports = {
  listarCatalogo,
  crearCatalogo,
  actualizarCatalogo,
  listarNotificaciones,
  crearNotificacion,
  actualizarEstadoNotificacion,
};
