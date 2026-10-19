const asyncHandler = require('../../middleware/async-handler');
const service = require('./afiliaciones.service');
const auditoria = require('../../utils/auditoria-afiliacion');

const historial = asyncHandler(async (req, res) => {
  res.json({ data: await service.historialDe(req.params.personaId) });
});

const vigente = asyncHandler(async (req, res) => {
  res.json({ data: await service.vigenteDe(req.params.personaId) });
});

const crear = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crear(req.body || {}, req) });
});

const actualizar = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizar(req.params.id, req.body || {}, req) });
});

const cambiarEmpleador = asyncHandler(async (req, res) => {
  res.json({ data: await service.cambiarEmpleador(req.params.personaId, req.body || {}, req) });
});

const desafiliar = asyncHandler(async (req, res) => {
  res.json({ data: await service.desafiliar(req.params.personaId, req.body || {}, req) });
});

const auditoriaDe = asyncHandler(async (req, res) => {
  res.json({ data: await auditoria.historial({ entidad: 'afiliacion', entidadId: req.params.id }) });
});

module.exports = { historial, vigente, crear, actualizar, cambiarEmpleador, desafiliar, auditoriaDe };
