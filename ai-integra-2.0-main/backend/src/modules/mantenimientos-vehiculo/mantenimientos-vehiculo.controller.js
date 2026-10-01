const asyncHandler = require('../../middleware/async-handler');
const service = require('./mantenimientos-vehiculo.service');

const listar = asyncHandler(async (req, res) => {
  const { estado, vehiculoId } = req.query;
  res.json({ data: await service.listar({ estado, vehiculoId }) });
});
const vehiculosDisponibles = asyncHandler(async (req, res) => {
  res.json({ data: await service.vehiculosDisponibles() });
});
const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});
const crear = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crear(req.body || {}, { usuarioId: req.usuario.id }) });
});
const registrarRepuesto = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.registrarRepuesto(req.params.id, req.body || {}, { usuarioId: req.usuario.id }) });
});
const cerrar = asyncHandler(async (req, res) => {
  res.json({ data: await service.cerrar(req.params.id, req.body || {}) });
});

module.exports = { listar, vehiculosDisponibles, obtener, crear, registrarRepuesto, cerrar };
