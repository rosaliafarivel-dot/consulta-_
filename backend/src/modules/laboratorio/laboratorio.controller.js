const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./laboratorio.service');

const listarCatalogo = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarCatalogo() });
});

const listarSolicitudes = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarSolicitudes() });
});

const agregarSolicitud = asyncHandler(async (req, res) => {
  const { paciente, ci, estudios, medicoSolicitante } = req.body || {};
  if (!paciente || !ci || !Array.isArray(estudios) || estudios.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'paciente, ci y al menos un estudio son requeridos');
  }
  const data = await service.agregarSolicitud({
    ...req.body, fichajeReservaId: req.fichajeReserva?.id, prs_paciente_id: req.fichajeReserva?.personaId,
  });
  res.status(201).json({ data });
});

const cancelarSolicitud = asyncHandler(async (req, res) => {
  const data = await service.cancelarSolicitud(req.params.id);
  res.json({ data });
});

const listarMuestras = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarMuestras() });
});

const tomarMuestra = asyncHandler(async (req, res) => {
  const data = await service.tomarMuestra(req.params.id);
  res.json({ data });
});

const rechazarMuestra = asyncHandler(async (req, res) => {
  const data = await service.rechazarMuestra(req.params.id, req.body?.motivo);
  res.json({ data });
});

const listarResultados = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarResultados() });
});

const registrarResultado = asyncHandler(async (req, res) => {
  const { valores } = req.body || {};
  if (!Array.isArray(valores) || valores.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'valores debe ser un arreglo con al menos un parámetro');
  }
  const data = await service.registrarResultado(req.params.solicitudId, { valores });
  res.status(201).json({ data });
});

const validarResultado = asyncHandler(async (req, res) => {
  const data = await service.validarResultado(req.params.id);
  res.json({ data });
});

module.exports = {
  listarCatalogo, listarSolicitudes, agregarSolicitud, cancelarSolicitud,
  listarMuestras, tomarMuestra, rechazarMuestra,
  listarResultados, registrarResultado, validarResultado,
};
