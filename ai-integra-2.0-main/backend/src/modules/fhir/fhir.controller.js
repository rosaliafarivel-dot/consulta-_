const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./fhir.service');

const obtenerPaciente = asyncHandler(async (req, res) => {
  res.json(await service.obtenerPaciente(req.params.id));
});

const buscarPaciente = asyncHandler(async (req, res) => {
  const { identifier } = req.query;
  if (!identifier) {
    throw new ApiError(400, 'datos_invalidos', 'El parámetro de búsqueda "identifier" (CI) es requerido');
  }
  res.json(await service.buscarPacientePorIdentifier(identifier));
});

const listarEncounters = asyncHandler(async (req, res) => {
  requerirPaciente(req.query.patient);
  res.json(await service.listarEncounters(req.query.patient));
});

const listarConditions = asyncHandler(async (req, res) => {
  requerirPaciente(req.query.patient);
  res.json(await service.listarConditions(req.query.patient));
});

const listarMedicationRequests = asyncHandler(async (req, res) => {
  requerirPaciente(req.query.patient);
  res.json(await service.listarMedicationRequests(req.query.patient));
});

const listarObservations = asyncHandler(async (req, res) => {
  requerirPaciente(req.query.patient);
  const { observations } = await service.listarObservationsYReportesLab(req.query.patient);
  res.json(observations);
});

const listarDiagnosticReports = asyncHandler(async (req, res) => {
  requerirPaciente(req.query.patient);
  const [{ reports }, informesImagen] = await Promise.all([
    service.listarObservationsYReportesLab(req.query.patient),
    service.listarDiagnosticReportsImagen(req.query.patient),
  ]);
  res.json({ ...reports, entry: [...reports.entry, ...informesImagen.entry], total: reports.total + informesImagen.total });
});

const listarAuditEvents = asyncHandler(async (req, res) => {
  res.json(await service.listarAuditEvents());
});

const listarConsents = asyncHandler(async (req, res) => {
  requerirPaciente(req.query.patient);
  res.json(await service.listarConsents(req.query.patient));
});

const obtenerResumenPaciente = asyncHandler(async (req, res) => {
  res.json(await service.obtenerResumenPaciente(req.params.id));
});

function requerirPaciente(patient) {
  if (!patient) {
    throw new ApiError(400, 'datos_invalidos', 'El parámetro de búsqueda "patient" es requerido');
  }
}

module.exports = {
  obtenerPaciente,
  buscarPaciente,
  listarEncounters,
  listarConditions,
  listarMedicationRequests,
  listarObservations,
  listarDiagnosticReports,
  listarAuditEvents,
  listarConsents,
  obtenerResumenPaciente,
};
