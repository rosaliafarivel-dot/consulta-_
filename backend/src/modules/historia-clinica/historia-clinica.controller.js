const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./historia-clinica.service');
const acceso = require('./acceso.service');
const alertas = require('./alertas.service');
const expediente = require('./expediente.service');
const lineaTiempo = require('./linea-tiempo.service');
const dashboard = require('./dashboard.service');

const listarTrazabilidad = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarTrazabilidad() });
});

const obtenerResumenClinico = asyncHandler(async (req, res) => {
  await acceso.verificarAcceso(req.params.personaId, req.usuario?.id);
  res.json({ data: await service.obtenerResumenClinico(req.params.personaId) });
});

const crearConsentimiento = asyncHandler(async (req, res) => {
  const { personaId, otorgadoPor, alcance } = req.body || {};
  if (!personaId || !otorgadoPor) {
    throw new ApiError(400, 'datos_invalidos', 'personaId y otorgadoPor son requeridos');
  }
  const data = await service.crearConsentimiento({ personaId, otorgadoPor, alcance, solicitanteId: req.usuario?.id });
  res.status(201).json({ data });
});

const obtenerConsentimiento = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerConsentimiento(req.params.id) });
});

const otorgarConsentimiento = asyncHandler(async (req, res) => {
  const { ci } = req.body || {};
  if (!ci) {
    throw new ApiError(400, 'ci_requerido', 'Debe reconfirmar el CI del asegurado para otorgar el acceso');
  }
  const data = await service.actualizarEstadoConsentimiento(req.params.id, 'otorgado', {
    ci,
    usuarioId: req.usuario?.id,
  });
  res.json({ data });
});

const rechazarConsentimiento = asyncHandler(async (req, res) => {
  const data = await service.actualizarEstadoConsentimiento(req.params.id, 'rechazado');
  res.json({ data });
});

// ── Alergias y antecedentes ────────────────────────────────────────────────
// Todas exigen el mismo consentimiento vigente que el resumen: se pueda leer o
// escribir en la historia de un paciente sólo con su autorización.

const listarAlergias = asyncHandler(async (req, res) => {
  await acceso.verificarAcceso(req.params.personaId, req.usuario?.id);
  res.json({ data: await alertas.listarAlergias(req.params.personaId, { incluirInactivas: true }) });
});

const crearAlergia = asyncHandler(async (req, res) => {
  await acceso.verificarAcceso(req.params.personaId, req.usuario?.id);
  const data = await alertas.crearAlergia(req.params.personaId, req.body || {}, req.usuario?.id);
  res.status(201).json({ data });
});

const actualizarAlergia = asyncHandler(async (req, res) => {
  const actual = await alertas.obtenerAlergia(req.params.id);
  await acceso.verificarAcceso(actual.personaId, req.usuario?.id);
  res.json({ data: await alertas.actualizarAlergia(req.params.id, req.body || {}) });
});

const listarAntecedentes = asyncHandler(async (req, res) => {
  await acceso.verificarAcceso(req.params.personaId, req.usuario?.id);
  res.json({ data: await alertas.listarAntecedentes(req.params.personaId) });
});

const crearAntecedente = asyncHandler(async (req, res) => {
  await acceso.verificarAcceso(req.params.personaId, req.usuario?.id);
  const data = await alertas.crearAntecedente(req.params.personaId, req.body || {}, req.usuario?.id);
  res.status(201).json({ data });
});

const actualizarAntecedente = asyncHandler(async (req, res) => {
  const actual = await alertas.obtenerAntecedente(req.params.id);
  await acceso.verificarAcceso(actual.personaId, req.usuario?.id);
  res.json({ data: await alertas.actualizarAntecedente(req.params.id, req.body || {}) });
});

const obtenerDashboard = asyncHandler(async (req, res) => {
  res.json({ data: await dashboard.obtenerDashboard(req.usuario?.id) });
});

const obtenerExpediente = asyncHandler(async (req, res) => {
  await acceso.verificarAcceso(req.params.personaId, req.usuario?.id);
  res.json({ data: await expediente.obtenerExpediente(req.params.personaId) });
});

const obtenerLineaTiempo = asyncHandler(async (req, res) => {
  await acceso.verificarAcceso(req.params.personaId, req.usuario?.id);
  res.json({ data: await lineaTiempo.obtenerLineaTiempo(req.params.personaId, req.query) });
});

module.exports = {
  obtenerDashboard,
  obtenerExpediente,
  obtenerLineaTiempo,
  listarAlergias,
  crearAlergia,
  actualizarAlergia,
  listarAntecedentes,
  crearAntecedente,
  actualizarAntecedente,
  listarTrazabilidad,
  obtenerResumenClinico,
  crearConsentimiento,
  obtenerConsentimiento,
  otorgarConsentimiento,
  rechazarConsentimiento,
};
