const ApiError = require('../../utils/api-error');
const asyncHandler = require('../../middleware/async-handler');
const service = require('./personas.service');
const grupoFamiliar = require('./grupo-familiar.service');

const listar = asyncHandler(async (req, res) => {
  const { q, rol, categoriaPadron, estadoIdentidad, conObservaciones, paraBaja, paraVinculo, derechosVigentes, page, limit } = req.query;
  res.json({ data: await service.listar({ q, rol, categoriaPadron, estadoIdentidad, conObservaciones, paraBaja, paraVinculo, derechosVigentes, page, limit }) });
});

const sugerenciasReserva = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 150) : '';
  res.json({ data: await service.listar({ q, sugerencias: true }) });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerPaciente(req.params.id) });
});

const beneficiarios = asyncHandler(async (req, res) => {
  res.json({ data: await service.beneficiariosDe(req.params.id, { incluirHistorial: req.query.historial === 'true' }) });
});

const correlativoInformeVigencia = asyncHandler(async (_req, res) => {
  const correlativo = await service.siguienteCorrelativoInformeVigencia();
  res.set('Cache-Control', 'no-store').json({ data: { correlativo } });
});

const verificarDerechos = asyncHandler(async (req, res) => {
  // `?complemento=` llega como cadena vacía; el servicio la trata como "sin complemento".
  const { tipoDocumento, numeroDocumento, complemento } = req.query;
  res.json({
    data: await service.verificarDerechos({
      tipoDocumento: tipoDocumento?.trim() || undefined,
      numeroDocumento: numeroDocumento?.trim(),
      complemento: complemento?.trim() || null,
    }),
  });
});

const crear = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crear(req.body || {}, req) });
});

const actualizar = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizar(req.params.id, req.body || {}, req) });
});

const guardarGrupo = asyncHandler(async (req, res) => {
  const id = req.params.id === undefined ? null : Number(req.params.id);
  if (id !== null && (!Number.isInteger(id) || id <= 0)) {
    throw new ApiError(400, 'persona_invalida', 'Identificador de persona inválido');
  }
  const data = await grupoFamiliar.guardar({ ...req.body, titularId: id }, req);
  res.status(id === null ? 201 : 200).json({ data });
});

const preverMatricula = asyncHandler(async (req, res) => {
  const matricula = await service.preverMatricula(req.query.base);
  res.set('Cache-Control', 'private, no-store').json({ data: { matricula } });
});

module.exports = { preverMatricula, guardarGrupo, sugerenciasReserva, listar, obtener, beneficiarios, verificarDerechos, correlativoInformeVigencia, crear, actualizar };
