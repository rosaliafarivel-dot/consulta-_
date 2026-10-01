const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./ambulancias.service');

// ── Ambulancias ──────────────────────────────────────────────────────

const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar() });
});

const crear = asyncHandler(async (req, res) => {
  const { amb_placa, amb_marca, amb_modelo, amb_anio, amb_tipo, amb_establecimiento_id } = req.body || {};
  if (!amb_placa || !amb_marca || !amb_modelo || !amb_anio || !amb_tipo || !amb_establecimiento_id) {
    throw new ApiError(400, 'datos_invalidos', 'amb_placa, amb_marca, amb_modelo, amb_anio, amb_tipo y amb_establecimiento_id son requeridos');
  }
  const data = await service.crear(req.body);
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

const actualizarUbicacion = asyncHandler(async (req, res) => {
  const { amb_lat, amb_lng } = req.body || {};
  const lat = Number(amb_lat);
  const lng = Number(amb_lng);
  if (amb_lat === undefined || amb_lng === undefined || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    throw new ApiError(400, 'datos_invalidos', 'amb_lat y amb_lng son requeridos y deben ser numéricos');
  }
  const data = await service.actualizarUbicacion(req.params.id, lat, lng);
  res.json({ data });
});

// ── Personal ─────────────────────────────────────────────────────────

const listarPersonal = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarPersonal() });
});

const crearPersonal = asyncHandler(async (req, res) => {
  const { pam_ci, pam_nombre, pam_apellido_paterno, pam_apellido_materno, pam_tipo, pam_establecimiento_id } = req.body || {};
  if (!pam_ci || !pam_nombre || !pam_apellido_paterno || !pam_apellido_materno || !pam_tipo || !pam_establecimiento_id) {
    throw new ApiError(400, 'datos_invalidos', 'pam_ci, pam_nombre, pam_apellido_paterno, pam_apellido_materno, pam_tipo y pam_establecimiento_id son requeridos');
  }
  const data = await service.crearPersonal(req.body);
  res.status(201).json({ data });
});

const actualizarPersonal = asyncHandler(async (req, res) => {
  const data = await service.actualizarPersonal(req.params.id, req.body || {});
  res.json({ data });
});

// ── Programación semanal ────────────────────────────────────────────

const listarProgramacion = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarProgramacion(req.query.ambulanciaId) });
});

const listarProgramacionVehiculos = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarProgramacionVehiculos(req.query.vehiculoId) });
});

const crearProgramacionVehiculo = asyncHandler(async (req, res) => {
  const { apg_dia_semana, apg_fecha, apg_hora_inicio, apg_hora_fin } = req.body || {};
  if ((!apg_dia_semana && !apg_fecha) || !apg_hora_inicio || !apg_hora_fin) {
    throw new ApiError(400, 'datos_invalidos', 'Indica un día semanal o una fecha, además de las horas');
  }
  const data = await service.crearProgramacionVehiculo(req.params.vehiculoId, req.body);
  res.status(201).json({ data });
});

const crearProgramacion = asyncHandler(async (req, res) => {
  const { apg_dia_semana, apg_hora_inicio, apg_hora_fin } = req.body || {};
  if (!apg_dia_semana || !apg_hora_inicio || !apg_hora_fin) {
    throw new ApiError(400, 'datos_invalidos', 'apg_dia_semana, apg_hora_inicio y apg_hora_fin son requeridos');
  }
  const data = await service.crearProgramacion(req.params.ambulanciaId, req.body);
  res.status(201).json({ data });
});

const actualizarProgramacion = asyncHandler(async (req, res) => {
  const data = await service.actualizarProgramacion(req.params.id, req.body || {});
  res.json({ data });
});

const eliminarProgramacion = asyncHandler(async (req, res) => {
  await service.eliminarProgramacion(req.params.id);
  res.status(204).send();
});

module.exports = {
  listar, crear, actualizar, actualizarUbicacion,
  listarPersonal, crearPersonal, actualizarPersonal,
  listarProgramacion, listarProgramacionVehiculos, crearProgramacionVehiculo,
  crearProgramacion, actualizarProgramacion, eliminarProgramacion,
};
