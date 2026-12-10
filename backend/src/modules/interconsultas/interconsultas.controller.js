const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./interconsultas.service');
const docConsulta = require('../trazabilidad-documental/consulta-externa');
const registroDocumental = require('../trazabilidad-documental/documentos.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const crear = asyncHandler(async (req, res) => {
  const { itc_medico_solicitante, itc_especialidad_id, itc_motivo } = req.body || {};
  if (!itc_medico_solicitante || !itc_especialidad_id || !itc_motivo) {
    throw new ApiError(400, 'datos_invalidos', 'itc_medico_solicitante, itc_especialidad_id e itc_motivo son requeridos');
  }
  const data = await service.crear(req.body, req.usuario?.id);
  res.status(201).json({ data });
});

const actualizarGestion = asyncHandler(async (req, res) => {
  const { estado, respuesta } = req.body || {};
  if (!estado) {
    throw new ApiError(400, 'datos_invalidos', 'estado es requerido');
  }
  const data = await service.actualizarGestion(req.params.id, { estado, respuesta });
  res.json({ data });
});

const hojaDerivacionPdf = asyncHandler(async (req, res) => {
  const doc = await docConsulta.hojaDerivacion(req.params.id, req.usuario);
  registroDocumental.enviar(res, doc);
});

module.exports = { listar, crear, actualizarGestion, hojaDerivacionPdf };
