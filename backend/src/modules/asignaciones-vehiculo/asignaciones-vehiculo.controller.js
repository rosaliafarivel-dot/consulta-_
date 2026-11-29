const asyncHandler = require('../../middleware/async-handler');
const service = require('./asignaciones-vehiculo.service');

const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar({ estado: req.query.estado }) });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});

const crear = asyncHandler(async (req, res) => {
  const data = await service.crear(req.body || {}, { usuarioId: req.usuario.id });
  res.status(201).json({ data });
});

const cerrar = asyncHandler(async (req, res) => {
  res.json({ data: await service.cerrar(req.params.id, req.body || {}) });
});

module.exports = { listar, obtener, crear, cerrar };
