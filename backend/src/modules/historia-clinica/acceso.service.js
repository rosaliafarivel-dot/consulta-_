const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

/**
 * Cuánto dura el permiso una vez otorgado. El consentimiento de acceso no es un
 * pase eterno: habilita al médico que lo pidió durante esta ventana, y pasada
 * ella tiene que volver a pedirlo.
 */
const VENTANA_ACCESO_HORAS = Number(process.env.HC_VENTANA_ACCESO_HORAS) > 0
  ? Number(process.env.HC_VENTANA_ACCESO_HORAS)
  : 4;

/**
 * Exige que el usuario tenga un consentimiento OTORGADO y vigente sobre este
 * paciente. Hasta ahora el flujo de "Solicitar autorización" sólo se respetaba
 * en el frontend: quien llamara directo a la API leía la historia igual.
 *
 * El permiso es personal: lo que se otorga a un usuario no habilita a otro.
 */
async function verificarAcceso(personaId, usuarioId) {
  const id = Number(personaId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ApiError(400, 'persona_invalida', 'El id del paciente no es válido');
  }
  if (!usuarioId) {
    throw new ApiError(401, 'no_autenticado', 'Falta el token de autenticación');
  }

  const desde = new Date(Date.now() - VENTANA_ACCESO_HORAS * 60 * 60 * 1000);
  const vigente = await prisma.consentimientoAcceso.findFirst({
    where: {
      personaId: id,
      solicitanteId: Number(usuarioId),
      estado: 'otorgado',
      otorgadoEn: { gte: desde },
    },
    orderBy: { otorgadoEn: 'desc' },
  });

  if (!vigente) {
    throw new ApiError(
      403,
      'consentimiento_requerido',
      'No hay una autorización vigente para abrir esta historia clínica. Solicítela al paciente.',
    );
  }
  return vigente;
}

module.exports = { verificarAcceso, VENTANA_ACCESO_HORAS };
