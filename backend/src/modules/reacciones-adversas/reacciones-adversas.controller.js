const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./reacciones-adversas.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { paciente, medicamentoId, reaccion, gravedad, descripcion, prescripcionId } = req.body || {};
  if (!paciente || !medicamentoId || !reaccion || !gravedad) {
    throw new ApiError(400, 'datos_invalidos', 'paciente, medicamentoId, reaccion y gravedad son requeridos');
  }
  const data = await service.crear({ paciente, medicamentoId, reaccion, gravedad, descripcion: descripcion ?? '', prescripcionId });
  res.status(201).json({ data });
});

const actualizarSeguimiento = asyncHandler(async (req, res) => {
  const { estado, notasSeguimiento } = req.body || {};
  const data = await service.actualizarSeguimiento(req.params.id, { estado, notasSeguimiento });
  res.json({ data });
});

module.exports = { listar, crear, actualizarSeguimiento };
