const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./dicom.service');

const listarStudies = asyncHandler(async (req, res) => {
  const patientId = req.query.PatientID;
  if (!patientId) {
    throw new ApiError(400, 'datos_invalidos', 'El parámetro PatientID es requerido');
  }
  res.json(await service.listarEstudiosPorPaciente(patientId));
});

const recibirStow = asyncHandler(async (req, res) => {
  const { status, body } = await service.recibirStow(req);
  res.status(status).json(body);
});

const recuperarInstancia = asyncHandler(async (req, res) => {
  const { studyUid, seriesUid, sopUid } = req.params;
  const bytes = await service.recuperarInstancia(studyUid, seriesUid, sopUid);
  const { boundary, body } = service.empaquetarWado(bytes);
  res.set('Content-Type', `multipart/related; type="application/dicom"; boundary=${boundary}`);
  res.send(body);
});

const recuperarInstanciaRaw = asyncHandler(async (req, res) => {
  const { studyUid, seriesUid, sopUid } = req.params;
  const bytes = await service.recuperarInstancia(studyUid, seriesUid, sopUid);
  res.set('Content-Type', 'application/dicom');
  res.send(bytes);
});

const listarEventos = asyncHandler(async (req, res) => {
  res.json({ data: await service.listarEventos() });
});

module.exports = { listarStudies, recibirStow, recuperarInstancia, recuperarInstanciaRaw, listarEventos };
