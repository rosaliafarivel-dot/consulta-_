const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./emergencias.service');

const listarTriaje = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarTriaje() });
});

const registrarIngreso = asyncHandler(async (req, res) => {
  const { numeroDocumento, nombres, primerApellido, segundoApellido, fechaNacimiento, sexo } = req.body || {};
  if (!numeroDocumento || !nombres) {
    throw new ApiError(400, 'datos_invalidos', 'Datos del asegurado incompletos');
  }
  const data = await service.registrarIngreso({ numeroDocumento, nombres, primerApellido, segundoApellido, fechaNacimiento, sexo });
  res.status(201).json({ data });
});

const crearTriajeManual = asyncHandler(async (req, res) => {
  const { nombre, ci, edad, genero, motivo, nivel } = req.body || {};
  if (!nombre || !ci || !motivo || !nivel) {
    throw new ApiError(400, 'datos_invalidos', 'nombre, ci, motivo y nivel son requeridos');
  }
  const data = await service.crearTriajeManual(req.body);
  res.status(201).json({ data });
});

const iniciarAtencion = asyncHandler(async (req, res) => {
  const data = await service.iniciarAtencion(req.params.id);
  res.json({ data });
});

const registrarAtencion = asyncHandler(async (req, res) => {
  const { motivo, procedimientos, diagnosticoId, estadoEgreso, observaciones } = req.body || {};
  if (!motivo || !estadoEgreso) {
    throw new ApiError(400, 'datos_invalidos', 'motivo y estadoEgreso son requeridos');
  }
  const data = await service.registrarAtencion(req.params.id, { motivo, procedimientos, diagnosticoId, estadoEgreso, observaciones });
  res.json({ data });
});

const listarObservacion = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarObservacion() });
});

const moverAObservacion = asyncHandler(async (req, res) => {
  const { cama, medico } = req.body || {};
  const data = await service.moverAObservacion(req.params.id, { cama, medico });
  res.status(201).json({ data });
});

const actualizarEstadoObservacion = asyncHandler(async (req, res) => {
  const { estado, nota } = req.body || {};
  if (!estado) {
    throw new ApiError(400, 'datos_invalidos', 'estado es requerido');
  }
  const data = await service.actualizarEstadoObservacion(req.params.id, estado, nota ?? '');
  res.json({ data });
});

const darDeAlta = asyncHandler(async (req, res) => {
  const { nota } = req.body || {};
  const data = await service.darDeAlta(req.params.id, nota ?? '');
  res.json({ data });
});

const listarRecursos = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarRecursos() });
});

module.exports = { listarTriaje, registrarIngreso, crearTriajeManual, iniciarAtencion, registrarAtencion, listarObservacion, moverAObservacion, actualizarEstadoObservacion, darDeAlta, listarRecursos };
