const asyncHandler = require('../../middleware/async-handler');
const service = require('./repuestos-vehiculo.service');

const flag = (v) => v === '1' || v === 'true';

const listar = asyncHandler(async (req, res) => {
  const { q, estado, tipo, criticos, disponibles } = req.query;
  res.json({ data: await service.listar({ q, estado, tipo, criticos: flag(criticos), disponibles: flag(disponibles) }) });
});
const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});
const crear = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crear(req.body || {}) });
});
const actualizar = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizar(req.params.id, req.body || {}) });
});

module.exports = { listar, obtener, crear, actualizar };
