const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./stock.service');

const listar = asyncHandler(async (req, res) => {
  const { almacenId, medicamentoId, q, agotados } = req.query;
  const data = await service.listarStock({ almacenId, medicamentoId, busqueda: q, incluirAgotados: agotados === '1' });
  res.json({ data });
});

const resumen = asyncHandler(async (req, res) => {
  res.json({ data: await service.resumen({ almacenId: req.query.almacenId }) });
});

const vencimientos = asyncHandler(async (req, res) => {
  const { dias, almacenId } = req.query;
  res.json({ data: await service.reporteVencimientos({ dias: dias === undefined ? undefined : Number(dias), almacenId }) });
});

const kardex = asyncHandler(async (req, res) => {
  const { medicamentoId, almacenId, desde, hasta } = req.query;
  res.json({ data: await service.kardex({ medicamentoId, almacenId, desde, hasta }) });
});

const ajustar = asyncHandler(async (req, res) => {
  const { lta_id, delta, motivo } = req.body || {};
  if (!lta_id) throw new ApiError(400, 'datos_invalidos', 'lta_id es requerido');
  const data = await service.ajustarLote({ loteId: lta_id, delta, motivo, usuarioId: req.usuario?.id });
  res.status(201).json({ data });
});

const listarMinimos = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarMinimos({ almacenId: req.query.almacenId }) });
});

const guardarMinimo = asyncHandler(async (req, res) => {
  const { smn_almacen_id, smn_medicamento_id, smn_minimo, smn_maximo } = req.body || {};
  const data = await service.guardarMinimo({ almacenId: smn_almacen_id, medicamentoId: smn_medicamento_id, minimo: smn_minimo, maximo: smn_maximo });
  res.json({ data });
});

const eliminarMinimo = asyncHandler(async (req, res) => {
  await service.eliminarMinimo(req.params.id);
  res.status(204).end();
});

const reposicion = asyncHandler(async (req, res) => {
  res.json({ data: await service.reposicion({ almacenId: req.query.almacenId }) });
});

const buscar = asyncHandler(async (req, res) => {
  res.json({ data: await service.buscarPorCodigo({ codigo: req.query.codigo, almacenId: req.query.almacenId }) });
});

module.exports = { listar, resumen, vencimientos, kardex, ajustar, listarMinimos, guardarMinimo, eliminarMinimo, reposicion, buscar };
