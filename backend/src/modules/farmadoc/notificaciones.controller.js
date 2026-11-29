const asyncHandler = require('../../middleware/async-handler');
const service = require('./notificaciones.service');

const listar = asyncHandler(async (req, res) =>
  res.json({ data: await service.listar(req.farmadoc.usuarioId, { soloNoLeidas: req.query.soloNoLeidas === 'true', limite: req.query.limite }) }));
const resumen = asyncHandler(async (req, res) => res.json({ data: await service.resumen(req.farmadoc.usuarioId) }));
const marcarLeida = asyncHandler(async (req, res) => res.json({ data: await service.marcarLeida(req.farmadoc.usuarioId, req.params.id) }));
const marcarTodas = asyncHandler(async (req, res) => res.json({ data: await service.marcarTodasLeidas(req.farmadoc.usuarioId) }));

module.exports = { listar, resumen, marcarLeida, marcarTodas };
