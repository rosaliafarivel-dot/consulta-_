const asyncHandler = require('../../middleware/async-handler');
const service = require('./relaciones-familiares.service');
const auditoria = require('../../utils/auditoria-afiliacion');

const listar = asyncHandler(async (req, res) => {
  const { titularPersonaId, beneficiarioPersonaId, estado, soloVigentes, pagina, porPagina } = req.query;
  const resultado = await service.listar({ titularPersonaId, beneficiarioPersonaId, estado, soloVigentes, pagina, porPagina });
  if (Array.isArray(resultado)) return res.json({ data: resultado });
  res.json(resultado);
});

const crear = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crear(req.body || {}, req) });
});

const cambiarEstado = asyncHandler(async (req, res) => {
  res.json({ data: await service.cambiarEstado(req.params.id, req.body || {}, req) });
});

const acreditar = asyncHandler(async (req, res) => {
  res.json({ data: await service.acreditar(req.params.id, req.body || {}, req) });
});

const terminar = asyncHandler(async (req, res) => {
  res.json({ data: await service.terminar(req.params.id, req.body || {}, req) });
});

const auditoriaDe = asyncHandler(async (req, res) => {
  res.json({ data: await auditoria.historial({ entidad: 'relacion_familiar', entidadId: req.params.id }) });
});

module.exports = { listar, crear, cambiarEstado, acreditar, terminar, auditoriaDe };
