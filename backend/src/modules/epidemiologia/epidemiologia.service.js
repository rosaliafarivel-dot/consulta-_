const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const TIPOS_NOTIFICACION = ['inmediata', 'semanal'];
const ESTADOS_NOTIFICACION = ['notificada', 'confirmada', 'descartada'];

// ── Catálogo de enfermedades notificables ─────────────────────────────

async function listarCatalogoEnfermedades() {
  const registros = await prisma.enfermedadNotificable.findMany({ orderBy: { id: 'desc' } });
  return registros.map(mapEnfermedad);
}

async function crearEnfermedadNotificable({ codigoCie10, nombre, tipoNotificacion }) {
  if (!codigoCie10 || !nombre || !tipoNotificacion) {
    throw new ApiError(400, 'datos_invalidos', 'codigoCie10, nombre y tipoNotificacion son requeridos');
  }
  if (!TIPOS_NOTIFICACION.includes(tipoNotificacion)) {
    throw new ApiError(400, 'tipo_notificacion_invalido', `tipoNotificacion debe ser uno de: ${TIPOS_NOTIFICACION.join(', ')}`);
  }
  const creado = await prisma.enfermedadNotificable.create({
    data: { codigoCie10, nombre, tipoNotificacion, activo: true },
  });
  return mapEnfermedad(creado);
}

async function actualizarEnfermedadNotificable(id, datos) {
  const existente = await prisma.enfermedadNotificable.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'enfermedad_no_encontrada', 'La enfermedad notificable no existe');
  }
  if (datos.tipoNotificacion !== undefined && !TIPOS_NOTIFICACION.includes(datos.tipoNotificacion)) {
    throw new ApiError(400, 'tipo_notificacion_invalido', `tipoNotificacion debe ser uno de: ${TIPOS_NOTIFICACION.join(', ')}`);
  }
  const data = {};
  if (datos.codigoCie10 !== undefined) data.codigoCie10 = datos.codigoCie10;
  if (datos.nombre !== undefined) data.nombre = datos.nombre;
  if (datos.tipoNotificacion !== undefined) data.tipoNotificacion = datos.tipoNotificacion;
  if (datos.activo !== undefined) data.activo = datos.activo;
  const actualizado = await prisma.enfermedadNotificable.update({ where: { id: Number(id) }, data });
  return mapEnfermedad(actualizado);
}

function mapEnfermedad(e) {
  return {
    enn_id: e.id,
    enn_codigo_cie10: e.codigoCie10,
    enn_nombre: e.nombre,
    enn_tipo_notificacion: e.tipoNotificacion,
    enn_activo: e.activo,
  };
}

// ── Notificaciones epidemiológicas ────────────────────────────────────

async function listarNotificaciones({ ci, estado } = {}) {
  const where = {};
  if (ci) where.ci = ci;
  if (estado) where.estado = estado;
  const registros = await prisma.notificacionEpidemiologica.findMany({
    where,
    orderBy: { id: 'desc' },
    include: { enfermedad: true },
  });
  return registros.map(mapNotificacion);
}

async function crearNotificacion(datos) {
  const {
    personaId, ci, paciente, enfermedadId, fechaDiagnostico,
    establecimientoId, medicoId, origenTipo, origenId, observaciones,
  } = datos;

  if (!ci || !paciente || !enfermedadId || !fechaDiagnostico) {
    throw new ApiError(400, 'datos_invalidos', 'ci, paciente, enfermedadId y fechaDiagnostico son requeridos');
  }

  const enfermedad = await prisma.enfermedadNotificable.findUnique({ where: { id: Number(enfermedadId) } });
  if (!enfermedad) {
    throw new ApiError(404, 'enfermedad_no_encontrada', 'La enfermedad notificable no existe');
  }
  if (!enfermedad.activo) {
    throw new ApiError(409, 'enfermedad_inactiva', 'La enfermedad notificable no está activa');
  }

  const creada = await prisma.notificacionEpidemiologica.create({
    data: {
      personaId: personaId != null ? Number(personaId) : null,
      ci,
      paciente,
      enfermedadId: Number(enfermedadId),
      fechaDiagnostico: new Date(fechaDiagnostico),
      establecimientoId: establecimientoId != null ? Number(establecimientoId) : null,
      medicoId: medicoId != null ? Number(medicoId) : null,
      origenTipo: origenTipo || null,
      origenId: origenId != null ? Number(origenId) : null,
      observaciones: observaciones || null,
      estado: 'notificada',
    },
    include: { enfermedad: true },
  });
  return mapNotificacion(creada);
}

async function actualizarEstadoNotificacion(id, estado) {
  if (!ESTADOS_NOTIFICACION.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_NOTIFICACION.join(', ')}`);
  }
  const existente = await prisma.notificacionEpidemiologica.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'notificacion_no_encontrada', 'La notificación no existe');
  }
  const actualizada = await prisma.notificacionEpidemiologica.update({
    where: { id: Number(id) },
    data: { estado },
    include: { enfermedad: true },
  });
  return mapNotificacion(actualizada);
}

function mapNotificacion(n) {
  return {
    noe_id: n.id,
    noe_persona_id: n.personaId,
    noe_ci: n.ci,
    noe_paciente: n.paciente,
    noe_enfermedad_id: n.enfermedadId,
    noe_enfermedad_nombre: n.enfermedad ? n.enfermedad.nombre : undefined,
    noe_enfermedad_codigo_cie10: n.enfermedad ? n.enfermedad.codigoCie10 : undefined,
    noe_fecha_diagnostico: n.fechaDiagnostico.toISOString().slice(0, 10),
    noe_establecimiento_id: n.establecimientoId,
    noe_medico_id: n.medicoId,
    noe_origen_tipo: n.origenTipo,
    noe_origen_id: n.origenId,
    noe_estado: n.estado,
    noe_observaciones: n.observaciones,
    noe_creado_en: n.creadoEn.toISOString(),
  };
}

module.exports = {
  listarCatalogoEnfermedades,
  crearEnfermedadNotificable,
  actualizarEnfermedadNotificable,
  listarNotificaciones,
  crearNotificacion,
  actualizarEstadoNotificacion,
  mapEnfermedad,
  mapNotificacion,
};
