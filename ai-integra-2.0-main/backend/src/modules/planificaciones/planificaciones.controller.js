const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./planificaciones.service');

const listar = asyncHandler(async (req, res) => {
  const { medicoId, especialidadId, establecimientoId, fecha } = req.query || {};
  const data = await service.listar({ medicoId, especialidadId, establecimientoId, fecha });
  res.json({ data });
});

const disponibilidad = asyncHandler(async (req, res) => {
  const { especialidadId, medicoId, fecha, establecimientoId } = req.query || {};
  const data = await service.obtenerDisponibilidad({ especialidadId, medicoId, fecha, establecimientoId });
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { establecimientoId, especialidadId, consultorioId, medicoId, fecha, horaInicio, horaFin, duracionCitaMinutos, cuposPresenciales, cuposVirtuales } = req.body || {};
  if (!establecimientoId || !especialidadId || !consultorioId || !medicoId || !fecha || !horaInicio || !horaFin || duracionCitaMinutos === undefined) {
    throw new ApiError(400, 'datos_invalidos', 'establecimientoId, especialidadId, consultorioId, medicoId, fecha, horaInicio, horaFin y duracionCitaMinutos son requeridos');
  }
  const data = await service.crear({
    establecimientoId, especialidadId, consultorioId, medicoId, fecha, horaInicio, horaFin,
    duracionCitaMinutos: Number(duracionCitaMinutos),
    cuposPresenciales: Number(cuposPresenciales ?? 0),
    cuposVirtuales: Number(cuposVirtuales ?? 0),
  });
  res.status(201).json({ data });
});

const actualizar = asyncHandler(async (req, res) => {
  const data = await service.actualizar(req.params.id, req.body || {});
  res.json({ data });
});

const cambiarEstado = asyncHandler(async (req, res) => {
  const { estado } = req.body || {};
  if (!estado) throw new ApiError(400, 'datos_invalidos', 'estado es requerido');
  const data = await service.cambiarEstado(req.params.id, estado);
  res.json({ data });
});

module.exports = { listar, disponibilidad, crear, actualizar, cambiarEstado };
