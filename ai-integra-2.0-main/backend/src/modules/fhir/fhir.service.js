const personas = require('../personas/personas.service');
const prescripciones = require('../prescripciones/prescripciones.service');
const diagnosticos = require('../diagnosticos/diagnosticos.service');
const laboratorio = require('../laboratorio/laboratorio.service');
const imagenologia = require('../imagenologia/imagenologia.service');
const historiaClinica = require('../historia-clinica/historia-clinica.service');
const internacion = require('../internacion/internacion.service');
const emergencias = require('../emergencias/emergencias.service');
const ApiError = require('../../utils/api-error');
const mappers = require('./fhir-mappers');

async function obtenerPaciente(id) {
  const paciente = await personas.obtenerPaciente(id).catch(() => null);
  if (!paciente) {
    throw new ApiError(404, 'no_encontrado', `No existe Patient/${id}`);
  }
  return mappers.aPatient(paciente);
}

async function buscarPacientePorIdentifier(ci) {
  const { paciente } = await personas.verificarDerechos({ numeroDocumento: ci });
  return mappers.bundle(paciente ? [mappers.aPatient(paciente)] : []);
}

async function listarEncounters(pacienteId) {
  const asegurado = await personas.obtenerPaciente(pacienteId).catch(() => null);
  if (!asegurado) return mappers.bundle([]);

  const [pacientesInternados, observaciones, triaje] = await Promise.all([
    internacion.listarPacientes(),
    emergencias.listarObservacion(),
    emergencias.listarTriaje(),
  ]);

  const encounters = [
    ...pacientesInternados
      .filter(p => p.ci === asegurado.numeroDocumento)
      .map(p => mappers.aEncounter({
        id: p.id, origen: 'internacion', cama: p.cama, diagnostico: p.diagnostico,
        fechaInicio: p.fechaIngreso, estado: p.estado, pacienteId: asegurado.id,
      })),
    ...observaciones
      .filter(o => o.ci === asegurado.numeroDocumento)
      .map(o => mappers.aEncounter({
        id: o.id, origen: 'emergencia', cama: o.cama, diagnostico: o.diagnostico,
        fechaInicio: o.horaIngreso, estado: o.estado, pacienteId: asegurado.id,
      })),
    ...triaje
      .filter(t => t.ci === asegurado.numeroDocumento)
      .map(t => mappers.aEncounter({
        id: t.id, origen: 'emergencia', cama: null, diagnostico: t.motivo,
        fechaInicio: t.horaIngreso, estado: t.estado, pacienteId: asegurado.id,
      })),
  ];

  return mappers.bundle(encounters);
}

async function listarConditions(pacienteId) {
  const [listaPrescripciones, listaDiagnosticos] = await Promise.all([
    prescripciones.listar(),
    diagnosticos.listar(),
  ]);

  const conditions = listaPrescripciones
    .filter(p => p.prs_paciente_id === Number(pacienteId) && p.prs_diagnostico_id != null)
    .map(p => {
      const diagnostico = listaDiagnosticos.find(d => d.dgn_id === p.prs_diagnostico_id);
      return diagnostico ? mappers.aCondition({
        prescripcionId: p.prs_id, pacienteId: p.prs_paciente_id, diagnostico, fecha: p.prs_fecha,
      }) : null;
    })
    .filter(Boolean);

  return mappers.bundle(conditions);
}

async function listarMedicationRequests(pacienteId) {
  const listaPrescripciones = await prescripciones.listar();
  const resultado = listaPrescripciones
    .filter(p => p.prs_paciente_id === Number(pacienteId))
    .flatMap(p => mappers.aMedicationRequests(p));

  return mappers.bundle(resultado);
}

async function listarObservationsYReportesLab(pacienteId) {
  const [asegurado, resultados] = await Promise.all([
    personas.obtenerPaciente(pacienteId).catch(() => null),
    laboratorio.listarResultados(),
  ]);
  if (!asegurado) return { observations: mappers.bundle([]), reports: mappers.bundle([]) };

  const propios = resultados.filter(r => r.ci === asegurado.numeroDocumento);
  const observations = propios.flatMap(r => mappers.aObservations(r, asegurado.id));
  const reports = propios.map(r => mappers.aDiagnosticReportLab(r, asegurado.id));

  return { observations: mappers.bundle(observations), reports: mappers.bundle(reports) };
}

async function listarDiagnosticReportsImagen(pacienteId) {
  const [asegurado, informes] = await Promise.all([
    personas.obtenerPaciente(pacienteId).catch(() => null),
    imagenologia.listarInformes(),
  ]);
  if (!asegurado) return mappers.bundle([]);

  const propios = informes.filter(i => i.ci === asegurado.numeroDocumento);
  return mappers.bundle(propios.map(i => mappers.aDiagnosticReportImagen(i, { pacienteId: asegurado.id })));
}

async function listarAuditEvents() {
  const eventos = await historiaClinica.listarTrazabilidad();
  return mappers.bundle(eventos.map(mappers.aAuditEvent));
}

async function listarConsents(pacienteId) {
  const consentimientos = await historiaClinica.listarConsentimientosPorAsegurado(pacienteId);
  return mappers.bundle(consentimientos.map(mappers.aConsent));
}

/**
 * Bundle tipo documento (estilo International Patient Summary): Patient +
 * Condition + MedicationRequest + Observation recientes — el "resumen
 * clínico" que un HIE real intercambiaría entre instituciones.
 */
async function obtenerResumenPaciente(id) {
  const [paciente, conditions, medicationRequests, observacionesYReportes] = await Promise.all([
    obtenerPaciente(id),
    listarConditions(id),
    listarMedicationRequests(id),
    listarObservationsYReportesLab(id),
  ]);

  const recursos = [
    paciente,
    ...conditions.entry.map((e) => e.resource),
    ...medicationRequests.entry.map((e) => e.resource),
    ...observacionesYReportes.observations.entry.map((e) => e.resource),
  ];

  return mappers.bundle(recursos, 'document');
}

module.exports = {
  obtenerPaciente,
  buscarPacientePorIdentifier,
  listarEncounters,
  listarConditions,
  listarMedicationRequests,
  listarObservationsYReportesLab,
  listarDiagnosticReportsImagen,
  listarAuditEvents,
  listarConsents,
  obtenerResumenPaciente,
};
