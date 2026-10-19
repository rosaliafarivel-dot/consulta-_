const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./productividad.service');

function leerFiltro(query) {
  const { desde, hasta, medicoId, especialidadId, establecimientoId } = query;
  if (!desde || !hasta) {
    throw new ApiError(400, 'datos_invalidos', 'desde y hasta son requeridos');
  }
  const filtro = {
    medicoId: medicoId ? Number(medicoId) : undefined,
    especialidadId: especialidadId ? Number(especialidadId) : undefined,
    establecimientoId: establecimientoId ? Number(establecimientoId) : undefined,
  };
  return { desde, hasta, filtro };
}

const capacidadInstalada = asyncHandler(async (req, res) => {
  const { desde, hasta, filtro } = leerFiltro(req.query);
  const data = await service.capacidadInstalada(desde, hasta, filtro);
  res.json({ data });
});

const indicadoresPeriodo = asyncHandler(async (req, res) => {
  const { desde, hasta, filtro } = leerFiltro(req.query);
  const data = await service.indicadoresPeriodo(desde, hasta, filtro);
  res.json({ data });
});

const productividadPorMedico = asyncHandler(async (req, res) => {
  const { desde, hasta, filtro } = leerFiltro(req.query);
  const data = await service.productividadPorMedico(desde, hasta, filtro);
  res.json({ data });
});

const inasistenciasPorMotivo = asyncHandler(async (req, res) => {
  const { desde, hasta, filtro } = leerFiltro(req.query);
  const data = await service.inasistenciasPorMotivo(desde, hasta, filtro);
  res.json({ data });
});

module.exports = { capacidadInstalada, indicadoresPeriodo, productividadPorMedico, inasistenciasPorMotivo };
