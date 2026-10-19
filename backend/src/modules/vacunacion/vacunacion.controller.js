const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./vacunacion.service');

const listarCatalogo = asyncHandler(async (req, res) => {
  const data = await service.listarCatalogo();
  res.json({ data });
});

const crearVacuna = asyncHandler(async (req, res) => {
  const { nombre, fabricante, enfermedadPrevenida, dosisRequeridas } = req.body || {};
  if (!nombre || !fabricante || !enfermedadPrevenida || !dosisRequeridas) {
    throw new ApiError(400, 'datos_invalidos', 'nombre, fabricante, enfermedadPrevenida y dosisRequeridas son requeridos');
  }
  const data = await service.crearVacuna(req.body);
  res.status(201).json({ data });
});

const actualizarVacuna = asyncHandler(async (req, res) => {
  const data = await service.actualizarVacuna(req.params.id, req.body || {});
  res.json({ data });
});

const listarAplicaciones = asyncHandler(async (req, res) => {
  const { ci } = req.query || {};
  const data = await service.listarAplicaciones({ ci });
  res.json({ data });
});

const registrarAplicacion = asyncHandler(async (req, res) => {
  const { ci, paciente, vacunaId, dosisNumero, fechaAplicacion, lote, aplicadoPor } = req.body || {};
  if (!ci || !paciente || !vacunaId || !dosisNumero || !fechaAplicacion || !lote || !aplicadoPor) {
    throw new ApiError(400, 'datos_invalidos', 'ci, paciente, vacunaId, dosisNumero, fechaAplicacion, lote y aplicadoPor son requeridos');
  }
  const data = await service.registrarAplicacion(req.body);
  res.status(201).json({ data });
});

const anularAplicacion = asyncHandler(async (req, res) => {
  const data = await service.anularAplicacion(req.params.id);
  res.json({ data });
});

module.exports = {
  listarCatalogo,
  crearVacuna,
  actualizarVacuna,
  listarAplicaciones,
  registrarAplicacion,
  anularAplicacion,
};
