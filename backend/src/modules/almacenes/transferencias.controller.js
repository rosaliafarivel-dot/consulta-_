const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./transferencias.service');

const listar = asyncHandler(async (req, res) => {
  const { almacenId, desde, hasta, estado } = req.query;
  res.json({ data: await service.listar({ almacenId, desde, hasta, estado }) });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});

const crear = asyncHandler(async (req, res) => {
  const { trc_almacen_origen_id, trc_almacen_destino_id, trc_observaciones, trc_directa, items } = req.body || {};
  if (!trc_almacen_origen_id || !trc_almacen_destino_id) {
    throw new ApiError(400, 'datos_invalidos', 'trc_almacen_origen_id y trc_almacen_destino_id son requeridos');
  }
  const data = await service.crear({
    almacenOrigenId: trc_almacen_origen_id,
    almacenDestinoId: trc_almacen_destino_id,
    observaciones: trc_observaciones,
    directa: trc_directa === true,
    items: (Array.isArray(items) ? items : []).map((i) => ({ medicamentoId: i.trt_medicamento_id, cantidad: i.trt_cantidad })),
    usuarioId: req.usuario?.id,
  });
  res.status(201).json({ data });
});

const despachar = asyncHandler(async (req, res) => {
  res.json({ data: await service.despachar(req.params.id, req.usuario?.id) });
});

const recibir = asyncHandler(async (req, res) => {
  res.json({ data: await service.recibir(req.params.id, (req.body || {}).items, req.usuario?.id) });
});

const anular = asyncHandler(async (req, res) => {
  res.json({ data: await service.anular(req.params.id, (req.body || {}).motivo, req.usuario?.id) });
});

module.exports = { listar, obtener, crear, despachar, recibir, anular };
