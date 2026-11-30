const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./remisiones.service');

const listarCabeceras = asyncHandler(async (req, res) => {
  const data = await service.listarCabeceras();
  res.json({ data });
});

const listarDetalles = asyncHandler(async (req, res) => {
  const data = await service.listarDetalles();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { rmc_almacen_id, rmc_tipo, items } = req.body || {};
  if (!rmc_almacen_id || !rmc_tipo) {
    throw new ApiError(400, 'datos_invalidos', 'rmc_almacen_id y rmc_tipo son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizarEstado = asyncHandler(async (req, res) => {
  const { estado } = req.body || {};
  if (!estado) {
    throw new ApiError(400, 'datos_invalidos', 'estado es requerido');
  }
  const data = await service.actualizarEstado(req.params.id, estado, req.usuario?.id);
  res.json({ data });
});

const agregarDetalle = asyncHandler(async (req, res) => {
  const { rmd_medicamento_id, rmd_cantidad } = req.body || {};
  if (!rmd_medicamento_id || !rmd_cantidad) {
    throw new ApiError(400, 'datos_invalidos', 'rmd_medicamento_id y rmd_cantidad son requeridos');
  }
  const data = await service.agregarDetalle(req.params.id, req.body);
  res.status(201).json({ data });
});

const eliminarDetalle = asyncHandler(async (req, res) => {
  await service.eliminarDetalle(req.params.id);
  res.status(204).send();
});

module.exports = { listarCabeceras, listarDetalles, crear, actualizarEstado, agregarDetalle, eliminarDetalle };
