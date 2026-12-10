const asyncHandler = require('../../middleware/async-handler');
const service = require('./servicios-ambulancia.service');
const { solicitudActual } = require('../../middleware/contexto-solicitud');

const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar({ ambulanciaId: req.query.ambulanciaId, estado: req.query.estado }) });
});

const crear = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crear(req.body) });
});

const finalizar = asyncHandler(async (req, res) => {
  res.json({ data: await service.finalizar(req.params.id, req.body) });
});

const cancelar = asyncHandler(async (req, res) => {
  const usuarioId = req.usuario?.id ?? solicitudActual()?.usuario?.id;
  res.json({ data: await service.cancelar(req.params.id, { motivo: req.body?.motivo, usuarioId }) });
});

module.exports = { listar, crear, finalizar, cancelar };
