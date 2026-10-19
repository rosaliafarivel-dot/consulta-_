const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./imagenologia.service');

const listarEquipos = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarEquipos() });
});

const listarSolicitudes = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarSolicitudes() });
});

const crear = asyncHandler(async (req, res) => {
  const { paciente, ci, estudio, tipo, medicoSolicitante, medicoId, urgente } = req.body || {};
  if (!paciente || !ci || !estudio || !tipo || !medicoSolicitante) {
    throw new ApiError(400, 'datos_invalidos', 'paciente, ci, estudio, tipo y medicoSolicitante son requeridos');
  }
  const data = await service.crear({ paciente, ci, estudio, tipo, medicoSolicitante, medicoId, urgente });
  res.status(201).json({ data });
});

const cancelarSolicitud = asyncHandler(async (req, res) => {
  const data = await service.cancelarSolicitud(req.params.id);
  res.json({ data });
});

const listarProgramacion = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarProgramacion() });
});

const programar = asyncHandler(async (req, res) => {
  const { equipo, fecha, hora } = req.body || {};
  if (!equipo || !fecha || !hora) {
    throw new ApiError(400, 'datos_invalidos', 'equipo, fecha y hora son requeridos');
  }
  const data = await service.programar(req.params.solicitudId, { equipo, fecha, hora });
  res.status(201).json({ data });
});

const listarInformes = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarInformes() });
});

const crearInforme = asyncHandler(async (req, res) => {
  const { radiologo, hallazgos, conclusion } = req.body || {};
  if (!radiologo || !hallazgos || !conclusion) {
    throw new ApiError(400, 'datos_invalidos', 'radiologo, hallazgos y conclusion son requeridos');
  }
  const data = await service.crearInforme(req.params.solicitudId, { radiologo, hallazgos, conclusion });
  res.status(201).json({ data });
});

const firmarInforme = asyncHandler(async (req, res) => {
  const data = await service.firmarInforme(req.params.id);
  res.json({ data });
});

module.exports = {
  listarEquipos, listarSolicitudes, crear, cancelarSolicitud,
  listarProgramacion, programar,
  listarInformes, crearInforme, firmarInforme,
};
