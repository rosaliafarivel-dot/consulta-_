const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./almacenes.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const listarEnfermeria = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar('enfermeria') });
});

const crear = asyncHandler(async (req, res) => {
  const { alm_codigo, alm_nombre, alm_ubicacion, alm_tipo } = req.body || {};
  if (!alm_codigo || !alm_nombre || !alm_ubicacion || !alm_tipo) {
    throw new ApiError(400, 'datos_invalidos', 'alm_codigo, alm_nombre, alm_ubicacion y alm_tipo son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const obtenerReporte = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerReporte() });
});

module.exports = { listar, listarEnfermeria, crear, obtenerReporte };
