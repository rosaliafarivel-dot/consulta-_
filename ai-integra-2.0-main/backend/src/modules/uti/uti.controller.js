const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./uti.service');

const listarCamas = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarCamas() });
});

const crearCama = asyncHandler(async (req, res) => {
  const { numero, sector, estado } = req.body || {};
  if (!numero || !sector) {
    throw new ApiError(400, 'datos_invalidos', 'numero y sector son requeridos');
  }
  const data = await service.crearCama({ numero, sector, estado });
  res.status(201).json({ data });
});

const eliminarCama = asyncHandler(async (req, res) => {
  const data = await service.eliminarCama(req.params.id);
  res.json({ data });
});

const admitirPaciente = asyncHandler(async (req, res) => {
  const { paciente, ci, diagnostico, medico } = req.body || {};
  if (!paciente || !ci) {
    throw new ApiError(400, 'datos_invalidos', 'paciente y ci son requeridos');
  }
  const data = await service.admitirPaciente(req.params.id, { paciente, ci, diagnostico: diagnostico ?? '', medico: medico ?? '' });
  res.json({ data });
});

const darDeAlta = asyncHandler(async (req, res) => {
  const data = await service.darDeAlta(req.params.id);
  res.json({ data });
});

const actualizarDatos = asyncHandler(async (req, res) => {
  const { numero, sector } = req.body || {};
  const data = await service.actualizarDatos(req.params.id, { numero, sector });
  res.json({ data });
});

const listarMonitoreo = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarMonitoreo() });
});

const listarEquipos = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarEquipos() });
});

const crearEquipo = asyncHandler(async (req, res) => {
  const { nombre, marca, numeroSerie } = req.body || {};
  if (!nombre || !marca || !numeroSerie) {
    throw new ApiError(400, 'datos_invalidos', 'nombre, marca y numeroSerie son requeridos');
  }
  const data = await service.crearEquipo(req.body);
  res.status(201).json({ data });
});

const actualizarEquipo = asyncHandler(async (req, res) => {
  const data = await service.actualizarEquipo(req.params.id, req.body || {});
  res.json({ data });
});

const eliminarEquipo = asyncHandler(async (req, res) => {
  const data = await service.eliminarEquipo(req.params.id);
  res.json({ data });
});

module.exports = {
  listarCamas, admitirPaciente, darDeAlta, actualizarDatos, listarMonitoreo,
  crearCama, eliminarCama,
  listarEquipos, crearEquipo, actualizarEquipo, eliminarEquipo,
};
