const asyncHandler = require('../../middleware/async-handler');
const service = require('./catalogo.service');

const listarCategorias = asyncHandler(async (req, res) => res.json({ data: await service.listarCategorias() }));
const listarInsumos = asyncHandler(async (req, res) =>
  res.json({ data: await service.listarInsumos({ soloActivos: req.query.activos === 'true' }) }));
const crearInsumo = asyncHandler(async (req, res) => res.status(201).json({ data: await service.crearInsumo(req.body || {}) }));
const editarInsumo = asyncHandler(async (req, res) => res.json({ data: await service.editarInsumo(req.params.id, req.body || {}) }));

module.exports = { listarCategorias, listarInsumos, crearInsumo, editarInsumo };
