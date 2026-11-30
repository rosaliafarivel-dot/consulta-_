const asyncHandler = require('../../middleware/async-handler');
const service = require('./organizacion.service');

const listarDepartamentos = asyncHandler(async (req, res) => res.json({ data: await service.listarDepartamentos() }));
const crearDepartamento = asyncHandler(async (req, res) => res.status(201).json({ data: await service.crearDepartamento(req.body || {}) }));
const editarDepartamento = asyncHandler(async (req, res) => res.json({ data: await service.editarDepartamento(req.params.id, req.body || {}) }));
const cambiarEstadoDepartamento = asyncHandler(async (req, res) =>
  res.json({ data: await service.cambiarEstadoDepartamento(req.params.id, (req.body || {}).fdd_activo) }));

const listarSucursales = asyncHandler(async (req, res) => res.json({ data: await service.listarSucursales() }));
const crearSucursal = asyncHandler(async (req, res) => res.status(201).json({ data: await service.crearSucursal(req.body || {}) }));
const editarSucursal = asyncHandler(async (req, res) => res.json({ data: await service.editarSucursal(req.params.id, req.body || {}) }));
const cambiarEstadoSucursal = asyncHandler(async (req, res) =>
  res.json({ data: await service.cambiarEstadoSucursal(req.params.id, (req.body || {}).fds_activo) }));

const mapa = asyncHandler(async (req, res) => res.json({ data: await service.mapaSucursales() }));

const stockSucursal = asyncHandler(async (req, res) => res.json({ data: await service.stockSucursal(req.params.id) }));

module.exports = {
  mapa,
  stockSucursal,
  listarDepartamentos, crearDepartamento, editarDepartamento, cambiarEstadoDepartamento,
  listarSucursales, crearSucursal, editarSucursal, cambiarEstadoSucursal,
};
