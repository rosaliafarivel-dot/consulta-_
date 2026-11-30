const asyncHandler = require('../../middleware/async-handler');
const service = require('./odontologia.service');

const listarConsultas = asyncHandler(async (req, res) => {
  const { ci, personaId } = req.query || {};
  res.json({ data: await service.listarConsultas(personaId !== undefined ? { personaId } : { ci }) });
});

const crearConsulta = asyncHandler(async (req, res) => {
  const data = await service.crearConsulta(req.body || {});
  res.status(201).json({ data });
});

const actualizarOdontograma = asyncHandler(async (req, res) => {
  const { pieza, estado } = req.body || {};
  const data = await service.actualizarOdontograma(req.params.id, { pieza, estado });
  res.json({ data });
});

const actualizarConsulta = asyncHandler(async (req, res) => {
  const { procedimientosRealizados, diagnostico } = req.body || {};
  const data = await service.actualizarProcedimientos(req.params.id, { procedimientosRealizados, diagnostico });
  res.json({ data });
});

module.exports = { listarConsultas, crearConsulta, actualizarOdontograma, actualizarConsulta };
