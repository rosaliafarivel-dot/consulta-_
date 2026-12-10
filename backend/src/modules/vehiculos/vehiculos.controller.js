const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./vehiculos.service');

const listar = asyncHandler(async (req, res) => {
  const { estado, tipo, q, disponibles } = req.query;
  res.json({ data: await service.listar({ estado, tipo, q, disponibles: disponibles === '1' || disponibles === 'true', usuarioId: req.usuario.id, rolCodigo: req.usuario.rolCodigo }) });
});

const resumen = asyncHandler(async (req, res) => {
  res.json({ data: await service.resumen() });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id, req.usuario) });
});

const crear = asyncHandler(async (req, res) => {
  const data = await service.crear(req.body || {});
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizar(req.params.id, req.body || {}) });
});

const actualizarUbicacion = asyncHandler(async (req, res) => {
  const { veh_lat, veh_lng } = req.body || {};
  const lat = Number(veh_lat);
  const lng = Number(veh_lng);
  if (veh_lat === undefined || veh_lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new ApiError(400, 'datos_invalidos', 'veh_lat y veh_lng deben ser coordenadas numéricas');
  }
  res.json({ data: await service.actualizarUbicacion(req.params.id, lat, lng, req.usuario) });
});

module.exports = { listar, resumen, obtener, crear, actualizar, actualizarUbicacion };
