const asyncHandler = require('../../middleware/async-handler');
const service = require('./quirurgico.service');

const listarQuirofanos = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarQuirofanos() });
});

const crearQuirofano = asyncHandler(async (req, res) => {
  const data = await service.crearQuirofano(req.body || {});
  res.status(201).json({ data });
});

const actualizarQuirofano = asyncHandler(async (req, res) => {
  const data = await service.actualizarQuirofano(req.params.id, req.body || {});
  res.json({ data });
});

const eliminarQuirofano = asyncHandler(async (req, res) => {
  const data = await service.eliminarQuirofano(req.params.id);
  res.json({ data });
});

const iniciarCirugia = asyncHandler(async (req, res) => {
  const data = await service.iniciarCirugia(req.params.id);
  res.json({ data });
});

const finalizarCirugia = asyncHandler(async (req, res) => {
  const { sala, horaFin } = req.body || {};
  const data = await service.finalizarCirugia(req.params.id, { sala, horaFin });
  res.json({ data });
});

const cancelarCirugia = asyncHandler(async (req, res) => {
  const data = await service.cancelarCirugia(req.params.id);
  res.json({ data });
});

const listarProgramacion = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarProgramacion() });
});

const crearCirugia = asyncHandler(async (req, res) => {
  const data = await service.crearCirugia(req.body || {});
  res.status(201).json({ data });
});

const actualizarCirugia = asyncHandler(async (req, res) => {
  const data = await service.actualizarCirugia(req.params.id, req.body || {});
  res.json({ data });
});

const eliminarCirugia = asyncHandler(async (req, res) => {
  const data = await service.eliminarCirugia(req.params.id);
  res.json({ data });
});

const listarPreoperatorio = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarPreoperatorio() });
});

const actualizarItemPreop = asyncHandler(async (req, res) => {
  const { completado } = req.body || {};
  const data = await service.actualizarItemPreop(req.params.id, req.params.indice, completado);
  res.json({ data });
});

const listarPostoperatorio = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarPostoperatorio() });
});

const darAltaPostoperatorio = asyncHandler(async (req, res) => {
  const data = await service.darAltaPostoperatorio(req.params.id);
  res.json({ data });
});

const registrarNotaOperatoria = asyncHandler(async (req, res) => {
  const { hallazgos, tecnica, incidentes, anestesia, duracionReal } = req.body || {};
  const data = await service.registrarNotaOperatoria(req.params.id, { hallazgos, tecnica, incidentes, anestesia, duracionReal });
  res.json({ data });
});

module.exports = {
  listarQuirofanos, listarProgramacion, listarPreoperatorio, listarPostoperatorio,
  iniciarCirugia, finalizarCirugia, cancelarCirugia,
  crearQuirofano, actualizarQuirofano, eliminarQuirofano,
  crearCirugia, actualizarCirugia, eliminarCirugia,
  actualizarItemPreop, darAltaPostoperatorio, registrarNotaOperatoria,
};
