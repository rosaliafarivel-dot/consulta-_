const asyncHandler = require('../../middleware/async-handler');
const service = require('./bajas.service');

const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar(req.query) });
});

const catalogo = asyncHandler(async (req, res) => {
  res.json({ data: service.catalogo() });
});

const vencimientos = asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'private, no-store').json({ data: await service.vencimientos(req.query) });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});

const solicitarValidacion = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.solicitarValidacion(req.body || {}, req) });
});

const validarSolicitud = asyncHandler(async (req, res) => {
  res.json({ data: await service.validarSolicitud(req.params.id, req) });
});

const anular = asyncHandler(async (req, res) => {
  res.json({ data: await service.anular(req.params.id, req.body || {}, req) });
});

const prorrogar = asyncHandler(async (req, res) => {
  res.json({ data: await service.prorrogarPorEstudios(req.params.relacionId, req.body || {}, req) });
});

module.exports = { listar, catalogo, vencimientos, obtener, solicitarValidacion, validarSolicitud, anular, prorrogar };
