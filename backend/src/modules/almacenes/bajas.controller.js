const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./bajas.service');

const listar = asyncHandler(async (req, res) => {
  const { almacenId, motivo, desde, hasta } = req.query;
  res.json({ data: await service.listar({ almacenId, motivo, desde, hasta }) });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});

const motivos = asyncHandler(async (req, res) => {
  res.json({ data: Object.entries(service.MOTIVOS).map(([codigo, etiqueta]) => ({ codigo, etiqueta })) });
});

const crear = asyncHandler(async (req, res) => {
  const { baj_almacen_id, baj_motivo, baj_observaciones, baj_incluir_vencidos, items } = req.body || {};
  if (!baj_almacen_id) throw new ApiError(400, 'datos_invalidos', 'baj_almacen_id es requerido');
  const data = await service.crear({
    almacenId: baj_almacen_id,
    motivo: baj_motivo,
    observaciones: baj_observaciones,
    incluirVencidos: baj_incluir_vencidos === true,
    items: (Array.isArray(items) ? items : []).map((i) => ({ loteId: i.bjd_lote_id, cantidad: i.bjd_cantidad })),
    usuarioId: req.usuario?.id,
  });
  res.status(201).json({ data });
});

module.exports = { listar, obtener, motivos, crear };
