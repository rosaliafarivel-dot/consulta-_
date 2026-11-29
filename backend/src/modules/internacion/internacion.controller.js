const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./internacion.service');

const listarCamas = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarCamas() });
});

const listarPacientes = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarPacientes() });
});

const actualizarDatosCuaderno = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizarDatosCuaderno(req.params.id, req.body || {}) });
});

const crearDesdeEmergencia = asyncHandler(async (req, res) => {
  const { nombre, ci, asegurado, beneficiario, distrito, horaIngreso, observacionesCuaderno, medico, diagnostico, camaId, observacionId, triajeId } = req.body || {};
  if (!nombre || !ci || !camaId) {
    throw new ApiError(400, 'datos_invalidos', 'nombre, ci y camaId son requeridos');
  }
  const data = await service.crearDesdeEmergencia({ nombre, ci, asegurado, beneficiario, distrito, horaIngreso, observacionesCuaderno, medico: medico ?? '', diagnostico: diagnostico ?? '', camaId, observacionId, triajeId });
  res.status(201).json({ data });
});

const crearIngresoDirecto = asyncHandler(async (req, res) => {
  const { nombre, ci, asegurado, beneficiario, distrito, fechaIngreso, horaIngreso, observacionesCuaderno, edad, camaId, medico, diagnostico } = req.body || {};
  if (!nombre || !ci || !camaId) {
    throw new ApiError(400, 'datos_invalidos', 'nombre, ci y camaId son requeridos');
  }
  const data = await service.crearIngresoDirecto({ nombre, ci, asegurado, beneficiario, distrito, fechaIngreso, horaIngreso, observacionesCuaderno, edad, camaId, medico: medico ?? '', diagnostico: diagnostico ?? '' });
  res.status(201).json({ data });
});

const listarEvoluciones = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarEvoluciones(req.query.pacienteId) });
});

const crearEvolucion = asyncHandler(async (req, res) => {
  const { pacienteId, medico, subjetivo, objetivo, plan } = req.body || {};
  if (!pacienteId || !subjetivo || !objetivo || !plan) {
    throw new ApiError(400, 'datos_invalidos', 'pacienteId, subjetivo, objetivo y plan son requeridos');
  }
  const data = await service.crearEvolucion({ pacienteId, medico, subjetivo, objetivo, plan });
  res.status(201).json({ data });
});

const listarDietas = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarDietas() });
});

const actualizarDieta = asyncHandler(async (req, res) => {
  const { dieta, restricciones, usuario } = req.body || {};
  const data = await service.actualizarDieta(req.params.id, { dieta, restricciones, usuario });
  res.json({ data });
});

const listarKardex = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarKardex() });
});

const actualizarKardexItem = asyncHandler(async (req, res) => {
  const { cambios, usuario } = req.body || {};
  const data = await service.actualizarKardexItem(req.params.pacienteId, req.params.medicamentoIndex, cambios ?? {}, usuario);
  res.json({ data });
});

const listarSolicitudesAlta = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarSolicitudesAlta() });
});

const procesarAlta = asyncHandler(async (req, res) => {
  const { epicrisis, tipoAlta, condicionEgreso, indicaciones, diagnosticoEgreso } = req.body || {};
  if (!tipoAlta) {
    throw new ApiError(400, 'datos_invalidos', 'tipoAlta es requerido');
  }
  const data = await service.procesarAlta(req.params.id, { epicrisis, tipoAlta, condicionEgreso, indicaciones, diagnosticoEgreso });
  res.json({ data });
});

module.exports = {
  listarCamas,
  listarPacientes,
  actualizarDatosCuaderno,
  crearDesdeEmergencia,
  crearIngresoDirecto,
  listarEvoluciones,
  crearEvolucion,
  listarDietas,
  actualizarDieta,
  listarKardex,
  actualizarKardexItem,
  listarSolicitudesAlta,
  procesarAlta,
};
