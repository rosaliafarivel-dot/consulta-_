const asyncHandler = require('../../middleware/async-handler');
const service = require('./hl7.service');

const listarMensajes = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarMensajes() });
});

const obtenerConfiguracion = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerConfiguracion() });
});

const actualizarConfiguracion = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizarConfiguracion(req.body, req.usuario?.id) });
});

const reenviarMensaje = asyncHandler(async (req, res) => {
  res.json({ data: await service.reenviarMensaje(req.params.id) });
});

module.exports = { listarMensajes, obtenerConfiguracion, actualizarConfiguracion, reenviarMensaje };
