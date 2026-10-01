/**
 * Mapeos puros de las entidades propias de INTEGRA (esquema con prefijo en
 * español, ver backend/prisma/schema.prisma) a recursos FHIR R4. No acceden
 * a la base de datos: reciben los objetos ya mapeados por los servicios de
 * dominio existentes (personas.service, prescripciones.service, etc.).
 */

function generoFhir(g) {
  if (g === 'M') return 'male';
  if (g === 'F') return 'female';
  return 'unknown';
}

function aPatient(paciente) {
  return {
    resourceType: 'Patient',
    id: String(paciente.id),
    active: paciente.derechos?.vigente === true,
    identifier: [{ system: 'urn:oid:bo:ci', value: paciente.numeroDocumento }],
    name: [{
      family: `${paciente.primerApellido} ${paciente.segundoApellido ?? ''}`.trim(),
      given: [paciente.nombres],
    }],
    gender: generoFhir(paciente.sexo),
    birthDate: typeof paciente.fechaNacimiento === 'string'
      ? paciente.fechaNacimiento.slice(0, 10)
      : paciente.fechaNacimiento?.toISOString().slice(0, 10),
    telecom: paciente.telefono ? [{ system: 'phone', value: paciente.telefono }] : [],
    address: paciente.direccion ? [{ text: paciente.direccion }] : [],
  };
}

/** Encuentro clínico. `origen` distingue la tabla fuente ("internacion" | "emergencia"). */
function aEncounter({ id, origen, cama, diagnostico, fechaInicio, estado, pacienteId }) {
  const enCurso = estado === 'activa' || estado === 'en_atencion' || estado === 'espera' || estado === 'observacion';
  return {
    resourceType: 'Encounter',
    id: `${origen}-${id}`,
    status: enCurso ? 'in-progress' : 'finished',
    class: origen === 'internacion'
      ? { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'IMP', display: 'inpatient encounter' }
      : { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: 'EMER', display: 'emergency' },
    subject: pacienteId != null ? { reference: `Patient/${pacienteId}` } : undefined,
    period: { start: fechaInicio },
    location: cama ? [{ location: { display: cama } }] : [],
    reasonCode: diagnostico ? [{ text: diagnostico }] : [],
  };
}

/** Diagnóstico asociado a una prescripción (única fuente con vínculo real paciente↔diagnóstico CIE-10). */
function aCondition({ prescripcionId, pacienteId, diagnostico, fecha }) {
  return {
    resourceType: 'Condition',
    id: `prs-${prescripcionId}`,
    subject: { reference: `Patient/${pacienteId}` },
    recordedDate: fecha,
    code: {
      coding: [{
        system: 'http://hl7.org/fhir/sid/icd-10',
        code: diagnostico.dgn_codigo_cie10,
        display: diagnostico.dgn_nombre,
      }],
      text: diagnostico.dgn_nombre,
    },
  };
}

const ESTADO_MEDICATION_REQUEST = { emitida: 'active', dispensada: 'completed', anulada: 'cancelled' };

/** Una prescripción con N ítems genera N MedicationRequest, agrupados por `groupIdentifier` (prs_codigo). */
function aMedicationRequests(prescripcion) {
  return prescripcion.prs_items.map((item, i) => ({
    resourceType: 'MedicationRequest',
    id: `${prescripcion.prs_id}-${i}`,
    status: ESTADO_MEDICATION_REQUEST[prescripcion.prs_estado] ?? 'unknown',
    intent: 'order',
    groupIdentifier: { value: prescripcion.prs_codigo },
    subject: prescripcion.prs_paciente_id != null ? { reference: `Patient/${prescripcion.prs_paciente_id}` } : undefined,
    authoredOn: prescripcion.prs_fecha,
    requester: { display: prescripcion.prs_medico_nombre },
    medicationCodeableConcept: { text: item.itp_medicamento_nombre },
    dosageInstruction: [{
      text: `${item.itp_dosis}, ${item.itp_frecuencia}, ${item.itp_duracion} (${item.itp_via})`,
    }],
  }));
}

/** Cada parámetro de un resultado de laboratorio es una Observation. `pacienteId` se resuelve por CI (ResultadoLab no tiene FK real a Asegurado). */
function aObservations(resultado, pacienteId) {
  return (resultado.valores || []).map((v, i) => ({
    resourceType: 'Observation',
    id: `${resultado.id}-${i}`,
    status: 'final',
    code: { text: v.parametro },
    subject: pacienteId != null ? { reference: `Patient/${pacienteId}` } : undefined,
    effectiveDateTime: resultado.fecha,
    valueString: v.valor,
    referenceRange: v.referencia ? [{ text: v.referencia }] : [],
    interpretation: v.alerta ? [{ text: 'Anormal' }] : [{ text: 'Normal' }],
  }));
}

const ESTADO_DIAGNOSTIC_REPORT_LAB = { pendiente: 'registered', parcial: 'partial', completo: 'final' };

function aDiagnosticReportLab(resultado, pacienteId) {
  return {
    resourceType: 'DiagnosticReport',
    id: `lab-${resultado.id}`,
    status: ESTADO_DIAGNOSTIC_REPORT_LAB[resultado.estado] ?? 'unknown',
    code: { text: resultado.estudio },
    subject: pacienteId != null ? { reference: `Patient/${pacienteId}` } : undefined,
    effectiveDateTime: resultado.fecha,
    result: (resultado.valores || []).map((_, i) => ({ reference: `Observation/${resultado.id}-${i}` })),
  };
}

function aDiagnosticReportImagen(informe, { pacienteId, estudioDicom } = {}) {
  return {
    resourceType: 'DiagnosticReport',
    id: `img-${informe.id}`,
    status: informe.estado === 'firmado' ? 'final' : 'preliminary',
    code: { text: informe.estudio },
    subject: pacienteId != null ? { reference: `Patient/${pacienteId}` } : undefined,
    effectiveDateTime: informe.fecha,
    performer: informe.radiologo ? [{ display: informe.radiologo }] : [],
    conclusion: informe.conclusion,
    conclusionCode: informe.hallazgos ? [{ text: informe.hallazgos }] : [],
    imagingStudy: estudioDicom ? [{ reference: `ImagingStudy/${estudioDicom.studyInstanceUid}` }] : [],
  };
}

/** Estudio de imagenología. Sin `identifier` (UID DICOM real) hasta la Fase C — ver dicom-mappers.js. */
function aImagingStudy(solicitud, { pacienteId, estudioDicom } = {}) {
  return {
    resourceType: 'ImagingStudy',
    id: `sim-${solicitud.id}`,
    status: solicitud.estado === 'realizada' ? 'available' : 'registered',
    subject: pacienteId != null ? { reference: `Patient/${pacienteId}` } : undefined,
    started: solicitud.fecha,
    procedureCode: [{ text: solicitud.estudio }],
    ...(estudioDicom ? {
      identifier: [{ system: 'urn:dicom:uid', value: `urn:oid:${estudioDicom.studyInstanceUid}` }],
      modality: [{ code: estudioDicom.modality }],
    } : {}),
  };
}

/**
 * Mapea `EventoTrazabilidad` (bitácora de accesos/modificaciones de Historia Clínica).
 * Esa tabla no registra éxito/fallo (solo hechos ya ocurridos), a diferencia de
 * `EventoAuditoria` (ASUSS) que sí lo hace — por eso `outcome` es siempre "0" (éxito) aquí.
 */
function aAuditEvent(evento) {
  return {
    resourceType: 'AuditEvent',
    id: String(evento.id),
    type: { text: evento.tipo },
    action: evento.tipo === 'acceso' ? 'R' : evento.tipo === 'modificacion' ? 'U' : 'E',
    recorded: `${evento.fecha}T${evento.hora}:00`,
    outcome: '0',
    agent: [{ who: { display: evento.usuario }, requestor: true, network: { address: evento.ip } }],
    entity: [{ name: evento.modulo, description: evento.detalle }],
  };
}

const ESTADO_CONSENT_FHIR = {
  pendiente: 'proposed',
  otorgado: 'active',
  rechazado: 'rejected',
  expirado: 'inactive',
};

function aConsent(consentimiento) {
  return {
    resourceType: 'Consent',
    id: String(consentimiento.cac_id),
    status: ESTADO_CONSENT_FHIR[consentimiento.cac_estado] ?? 'proposed',
    scope: { text: consentimiento.cac_alcance },
    patient: { reference: `Patient/${consentimiento.cac_persona_id}` },
    dateTime: consentimiento.cac_creado_en,
    performer: [{ display: consentimiento.cac_otorgado_por }],
    provision: { period: { end: consentimiento.cac_expiracion } },
  };
}

function bundle(recursos, tipo = 'searchset') {
  return {
    resourceType: 'Bundle',
    type: tipo,
    total: recursos.length,
    entry: recursos.map(resource => ({ resource })),
  };
}

module.exports = {
  aPatient,
  aEncounter,
  aCondition,
  aMedicationRequests,
  aObservations,
  aDiagnosticReportLab,
  aDiagnosticReportImagen,
  aImagingStudy,
  aAuditEvent,
  aConsent,
  bundle,
};
