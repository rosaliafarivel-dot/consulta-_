const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { VENTANA_ACCESO_HORAS } = require('./acceso.service');

/**
 * Tablero de inicio del módulo: lo que el usuario hizo con la historia clínica
 * hoy y a qué pacientes puede volver a entrar sin pedir otra autorización.
 *
 * Todo sale de los consentimientos que ESTE usuario solicitó (`solicitanteId`):
 * cada uno ve lo suyo, nunca la actividad de otro. La actividad de toda la
 * institución sigue siendo asunto de la pantalla de trazabilidad.
 */

const RECIENTES = 8;
// Se piden más filas que las que se muestran porque un mismo paciente puede
// repetirse (varias autorizaciones) y hay que quedarse con los distintos.
const FILAS_PARA_RECIENTES = 50;

const HORA_MS = 60 * 60 * 1000;

function nombreCompleto(p) {
  return [p.nombres, p.primerApellido, p.segundoApellido].filter(Boolean).join(' ');
}

function inicioDelDia(ahora) {
  const d = new Date(ahora);
  d.setHours(0, 0, 0, 0);
  return d;
}

const distintos = (filas) => new Set(filas.map((f) => f.personaId)).size;

async function obtenerDashboard(usuarioId, ahora = new Date()) {
  if (!usuarioId) {
    throw new ApiError(401, 'no_autenticado', 'Falta el token de autenticación');
  }
  const solicitanteId = Number(usuarioId);
  const desdeVentana = new Date(ahora.getTime() - VENTANA_ACCESO_HORAS * HORA_MS);
  const desdeHoy = inicioDelDia(ahora);
  const otorgado = { solicitanteId, estado: 'otorgado' };

  const [ultimos, deHoy, activos] = await Promise.all([
    prisma.consentimientoAcceso.findMany({
      where: otorgado,
      orderBy: { otorgadoEn: 'desc' },
      take: FILAS_PARA_RECIENTES,
      include: { persona: { select: { id: true, nombres: true, primerApellido: true, segundoApellido: true, numeroDocumento: true } } },
    }),
    prisma.consentimientoAcceso.findMany({
      where: { ...otorgado, otorgadoEn: { gte: desdeHoy } },
      select: { personaId: true },
    }),
    prisma.consentimientoAcceso.findMany({
      where: { ...otorgado, otorgadoEn: { gte: desdeVentana } },
      select: { personaId: true },
    }),
  ]);

  // Un paciente aparece una sola vez, con su autorización más reciente.
  const vistos = new Set();
  const recientes = [];
  for (const c of ultimos) {
    if (!c.otorgadoEn || vistos.has(c.personaId)) continue;
    vistos.add(c.personaId);
    const venceEn = new Date(c.otorgadoEn.getTime() + VENTANA_ACCESO_HORAS * HORA_MS);
    recientes.push({
      consentimiento_id: c.id,
      persona_id: c.personaId,
      nombre: nombreCompleto(c.persona),
      documento: c.persona.numeroDocumento ?? null,
      otorgado_en: c.otorgadoEn.toISOString(),
      vigente_hasta: venceEn.toISOString(),
      activa: venceEn > ahora,
    });
    if (recientes.length === RECIENTES) break;
  }

  return {
    ventana_horas: VENTANA_ACCESO_HORAS,
    resumen: {
      accesos_activos: distintos(activos),
      autorizaciones_hoy: deHoy.length,
      pacientes_hoy: distintos(deHoy),
    },
    recientes,
  };
}

module.exports = { obtenerDashboard, RECIENTES };
