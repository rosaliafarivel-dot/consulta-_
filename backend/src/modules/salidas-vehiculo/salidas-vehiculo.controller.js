const asyncHandler = require('../../middleware/async-handler');
const service = require('./salidas-vehiculo.service');

const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar({ estado: req.query.estado }) });
});

const asignacionesDisponibles = asyncHandler(async (req, res) => {
  res.json({ data: await service.asignacionesDisponibles() });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});

const crear = asyncHandler(async (req, res) => {
  const data = await service.crear(req.body || {}, { usuarioId: req.usuario.id });
  res.status(201).json({ data });
});

const registrarEntrada = asyncHandler(async (req, res) => {
  res.json({ data: await service.registrarEntrada(req.params.id, req.body || {}, { usuarioId: req.usuario.id }) });
});

module.exports = { listar, asignacionesDisponibles, obtener, crear, registrarEntrada };
