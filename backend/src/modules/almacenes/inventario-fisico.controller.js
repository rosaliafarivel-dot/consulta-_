const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./inventario-fisico.service');

const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar({ almacenId: req.query.almacenId, estado: req.query.estado, periodoMes: req.query.periodoMes }) });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});

const abrir = asyncHandler(async (req, res) => {
  const { ifc_almacen_id, ifc_medicamento_id, ifc_ciego, ifc_observaciones } = req.body || {};
  if (!ifc_almacen_id) throw new ApiError(400, 'datos_invalidos', 'ifc_almacen_id es requerido');
  const data = await service.abrir({
    almacenId: ifc_almacen_id, medicamentoId: ifc_medicamento_id, ciego: ifc_ciego === true,
    observaciones: ifc_observaciones, usuarioId: req.usuario?.id,
  });
  res.status(201).json({ data });
});

const programarMensual = asyncHandler(async (req, res) => {
  const { almacenId, periodoMes, fechaProgramada, ciego, observaciones } = req.body || {};
  const data = await service.programarMensual({
    almacenId, periodoMes, fechaProgramada, ciego: ciego === true, observaciones, usuarioId: req.usuario?.id,
  });
  res.status(201).json({ data });
});

const iniciarProgramado = asyncHandler(async (req, res) => {
  res.json({ data: await service.iniciarProgramado(req.params.id, req.usuario?.id) });
});

const conteos = asyncHandler(async (req, res) => {
  res.json({ data: await service.registrarConteos(req.params.id, (req.body || {}).items, req.usuario?.id) });
});

const cerrar = asyncHandler(async (req, res) => {
  res.json({ data: await service.cerrar(req.params.id, req.usuario?.id) });
});

const anular = asyncHandler(async (req, res) => {
  res.json({ data: await service.anular(req.params.id, (req.body || {}).motivo, req.usuario?.id) });
});

module.exports = { listar, obtener, abrir, programarMensual, iniciarProgramado, conteos, cerrar, anular };
