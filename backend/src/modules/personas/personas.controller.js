const asyncHandler = require('../../middleware/async-handler');
const service = require('./personas.service');

const listar = asyncHandler(async (req, res) => {
  const { q, rol, estadoIdentidad, conObservaciones, paraBaja, paraVinculo, derechosVigentes, page, limit } = req.query;
  res.json({ data: await service.listar({ q, rol, estadoIdentidad, conObservaciones, paraBaja, paraVinculo, derechosVigentes, page, limit }) });
});

const sugerenciasReserva = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 150) : '';
  res.json({ data: await service.listar({ q, sugerencias: true }) });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerPaciente(req.params.id) });
});

const beneficiarios = asyncHandler(async (req, res) => {
  res.json({ data: await service.beneficiariosDe(req.params.id) });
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

module.exports = { sugerenciasReserva, listar, obtener, beneficiarios, verificarDerechos, crear, actualizar };
