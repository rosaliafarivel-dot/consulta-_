const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./interconsultas.service');
const docConsulta = require('../trazabilidad-documental/consulta-externa');
const registroDocumental = require('../trazabilidad-documental/documentos.service');

const listar = asyncHandler(async (req, res) => {
  const data = await service.listar();
  res.json({ data });
});

const listarReferencias = asyncHandler(async (req, res) => {
  const personaId = Number(req.query.personaId);
  const especialidadIds = String(req.query.especialidadIds || req.query.especialidadId || '')
    .split(',').map(valor => Number(valor.trim()));
  if (!Number.isSafeInteger(personaId) || personaId <= 0 || !especialidadIds.length ||
      especialidadIds.some(id => !Number.isSafeInteger(id) || id <= 0)) {
    throw new ApiError(400, 'datos_invalidos', 'personaId y especialidadIds válidos son requeridos');
  }
  const data = await service.listarReferencias(personaId, especialidadIds);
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
  try {
    const doc = await docConsulta.hojaDerivacion(req.params.id, req.usuario);
    registroDocumental.enviar(res, doc);
  } catch (err) {
    if (err?.code === 'sin_acceso_cotizaciones') {
      const doc = await docConsulta.hojaDerivacion(req.params.id, req.usuario, { directo: true });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${doc.nombre}"`);
      return res.send(doc.buffer);
    }
    throw err;
  }
});

module.exports = { listar, listarReferencias, crear, actualizarGestion, hojaDerivacionPdf };
