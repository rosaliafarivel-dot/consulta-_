const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ORIGENES_VALIDOS = ['cirugia', 'procedimiento_invasivo'];

/** Lista los consentimientos registrados para un origen (p.ej. una cirugía) dado. */
async function listarPorOrigen(origenTipo, origenId) {
  if (!origenTipo || !origenId) {
    throw new ApiError(400, 'datos_invalidos', 'origenTipo y origenId son requeridos');
  }
  const registros = await prisma.consentimientoProcedimiento.findMany({
    where: { origenTipo, origenId: Number(origenId) },
    orderBy: { id: 'desc' },
  });
  return registros.map(mapConsentimiento);
}

async function crearConsentimiento({
  personaId, ci, paciente, origenTipo, origenId,
  procedimientoDescripcion, riesgosExplicados, medicoId,
}) {
  if (!ci || !paciente || !origenTipo || !origenId || !procedimientoDescripcion) {
    throw new ApiError(
      400,
      'datos_invalidos',
      'ci, paciente, origenTipo, origenId y procedimientoDescripcion son requeridos',
    );
  }
  if (!ORIGENES_VALIDOS.includes(origenTipo)) {
    throw new ApiError(400, 'origen_invalido', `origenTipo debe ser uno de: ${ORIGENES_VALIDOS.join(', ')}`);
  }

  const creado = await prisma.consentimientoProcedimiento.create({
    data: {
      personaId: personaId ? Number(personaId) : null,
      ci,
      paciente,
      origenTipo,
      origenId: Number(origenId),
      procedimientoDescripcion,
      riesgosExplicados: riesgosExplicados || null,
      medicoId: medicoId ? Number(medicoId) : null,
      estado: 'pendiente',
    },
  });
  return mapConsentimiento(creado);
}

/**
 * Otorgar exige que el operador re-confirme el CI real del paciente (verificación
 * física de identidad) antes de aceptar el consentimiento — mismo patrón de defensa en
 * profundidad usado en historia-clinica.service.js para ConsentimientoAcceso: si el CI
 * ingresado no coincide con el CI real registrado, se rechaza con un error explícito
 * aunque el frontend ya lo haya validado (gate de UX, no de seguridad).
 */
async function otorgarConsentimiento(id, { ciConfirmacion }) {
  const consentimiento = await obtenerOrFallar(id);
  if (consentimiento.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'El consentimiento ya no está pendiente');
  }

  const ciIngresado = (ciConfirmacion || '').trim();
  if (!ciIngresado) {
    throw new ApiError(400, 'ci_requerido', 'Debe reconfirmar el CI del paciente para otorgar el consentimiento');
  }
  if (ciIngresado !== consentimiento.ci) {
    throw new ApiError(400, 'ci_no_coincide', 'El CI ingresado no coincide con el paciente de este consentimiento');
  }

  const actualizado = await prisma.consentimientoProcedimiento.update({
    where: { id: Number(id) },
    data: { estado: 'otorgado', fechaOtorgado: new Date(), ciConfirmacion: ciIngresado },
  });
  return mapConsentimiento(actualizado);
}

async function rechazarConsentimiento(id) {
  const consentimiento = await obtenerOrFallar(id);
  if (consentimiento.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'El consentimiento ya no está pendiente');
  }
  const actualizado = await prisma.consentimientoProcedimiento.update({
    where: { id: Number(id) },
    data: { estado: 'rechazado' },
  });
  return mapConsentimiento(actualizado);
}

async function obtenerOrFallar(id) {
  const consentimiento = await prisma.consentimientoProcedimiento.findUnique({ where: { id: Number(id) } });
  if (!consentimiento) {
    throw new ApiError(404, 'consentimiento_no_encontrado', 'El consentimiento no existe');
  }
  return consentimiento;
}

function mapConsentimiento(c) {
  return {
    cop_id: c.id,
    cop_persona_id: c.personaId,
    cop_ci: c.ci,
    cop_paciente: c.paciente,
    cop_origen_tipo: c.origenTipo,
    cop_origen_id: c.origenId,
    cop_procedimiento_descripcion: c.procedimientoDescripcion,
    cop_riesgos_explicados: c.riesgosExplicados,
    cop_medico_id: c.medicoId,
    cop_ci_confirmacion: c.ciConfirmacion,
    cop_estado: c.estado,
    cop_fecha_otorgado: c.fechaOtorgado,
    cop_creado_en: c.creadoEn,
  };
}

module.exports = {
  listarPorOrigen,
  crearConsentimiento,
  otorgarConsentimiento,
  rechazarConsentimiento,
};
