const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./ingresos.service');

const listarCabeceras = asyncHandler(async (req, res) => {
  const data = await service.listarCabeceras();
  res.json({ data });
});

const listarDetalles = asyncHandler(async (req, res) => {
  const data = await service.listarDetalles();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { igc_almacen_id, igc_tipo, items } = req.body || {};
  if (!igc_almacen_id || !igc_tipo) {
    throw new ApiError(400, 'datos_invalidos', 'igc_almacen_id e igc_tipo son requeridos');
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
  const { igd_medicamento_id, igd_cantidad, igd_lote, igd_fecha_vencimiento } = req.body || {};
  if (!igd_medicamento_id || !igd_cantidad || !igd_fecha_vencimiento) {
    throw new ApiError(400, 'datos_invalidos', 'igd_medicamento_id, igd_cantidad e igd_fecha_vencimiento son requeridos');
  }
  const data = await service.agregarDetalle(req.params.id, req.body);
  res.status(201).json({ data });
});

const eliminarDetalle = asyncHandler(async (req, res) => {
  await service.eliminarDetalle(req.params.id);
  res.status(204).send();
});

module.exports = { listarCabeceras, listarDetalles, crear, actualizarEstado, agregarDetalle, eliminarDetalle };
