const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ESTADOS_CASO = ['abierto', 'en_seguimiento', 'cerrado'];

// ── Casos sociales ───────────────────────────────────────────────────

async function listar({ personaId } = {}) {
  const registros = await prisma.casoSocial.findMany({
    where: personaId ? { personaId: Number(personaId) } : undefined,
    orderBy: { id: 'desc' },
    include: { seguimientos: { orderBy: { id: 'desc' } }, derivaciones: { orderBy: { id: 'desc' } } },
  });
  return registros.map(mapCaso);
}

async function obtener(id) {
  const caso = await prisma.casoSocial.findUnique({
    where: { id: Number(id) },
    include: { seguimientos: { orderBy: { id: 'desc' } }, derivaciones: { orderBy: { id: 'desc' } } },
  });
  if (!caso) {
    throw new ApiError(404, 'caso_no_encontrado', 'El caso social no existe');
  }
  return mapCaso(caso);
}

async function crear(datos) {
  const persona = await prisma.persona.findUnique({ where: { id: Number(datos.cst_persona_id) } });
  if (!persona) {
    throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');
  }
  const creado = await prisma.casoSocial.create({
    data: datosDesdeEntrada(datos),
    include: { seguimientos: true, derivaciones: true },
  });
  return mapCaso(creado);
}

async function actualizarEstado(id, estado) {
  if (!ESTADOS_CASO.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_CASO.join(', ')}`);
  }
  const existente = await prisma.casoSocial.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'caso_no_encontrado', 'El caso social no existe');
  }
  const actualizado = await prisma.casoSocial.update({
    where: { id: Number(id) },
    data: { estado, fechaCierre: estado === 'cerrado' ? new Date() : null },
    include: { seguimientos: { orderBy: { id: 'desc' } }, derivaciones: { orderBy: { id: 'desc' } } },
  });
  return mapCaso(actualizado);
}

function datosDesdeEntrada(d, parcial = false) {
  const data = {};
  const set = (campo, valor) => { if (!parcial || valor !== undefined) data[campo] = valor; };
  if (d.cst_persona_id !== undefined) set('personaId', d.cst_persona_id);
  if (d.cst_establecimiento_id !== undefined) set('establecimientoId', d.cst_establecimiento_id);
  if (d.cst_motivo !== undefined) set('motivo', d.cst_motivo);
  if (d.cst_tipo_vulnerabilidad !== undefined) set('tipoVulnerabilidad', d.cst_tipo_vulnerabilidad);
  if (d.cst_valoracion_socioeconomica !== undefined) set('valoracionSocioeconomica', d.cst_valoracion_socioeconomica || null);
  if (d.cst_valoracion_familiar !== undefined) set('valoracionFamiliar', d.cst_valoracion_familiar || null);
  if (d.cst_trabajador_social !== undefined) set('trabajadorSocial', d.cst_trabajador_social);
  if (!parcial) data.estado = 'abierto';
  return data;
}

function mapCaso(c) {
  return {
    cst_id: c.id,
    cst_persona_id: c.personaId,
    cst_establecimiento_id: c.establecimientoId,
    cst_fecha_apertura: c.fechaApertura.toISOString().slice(0, 10),
    cst_motivo: c.motivo,
    cst_tipo_vulnerabilidad: c.tipoVulnerabilidad,
    cst_valoracion_socioeconomica: c.valoracionSocioeconomica,
    cst_valoracion_familiar: c.valoracionFamiliar,
    cst_trabajador_social: c.trabajadorSocial,
    cst_estado: c.estado,
    cst_fecha_cierre: c.fechaCierre ? c.fechaCierre.toISOString().slice(0, 10) : null,
    seguimientos: (c.seguimientos ?? []).map(mapSeguimiento),
    derivaciones: (c.derivaciones ?? []).map(mapDerivacion),
  };
}

// ── Seguimiento (notas de evolución del caso) ─────────────────────────

async function agregarSeguimiento(casoId, { nota, trabajadorSocial }) {
  const caso = await prisma.casoSocial.findUnique({ where: { id: Number(casoId) } });
  if (!caso) {
    throw new ApiError(404, 'caso_no_encontrado', 'El caso social no existe');
  }
  const creado = await prisma.casoSocialSeguimiento.create({
    data: { casoId: caso.id, nota, trabajadorSocial },
  });
  // Un caso 'abierto' con al menos un seguimiento pasa a 'en_seguimiento'.
  if (caso.estado === 'abierto') {
    await prisma.casoSocial.update({ where: { id: caso.id }, data: { estado: 'en_seguimiento' } });
  }
  return mapSeguimiento(creado);
}

function mapSeguimiento(s) {
  return {
    css_id: s.id,
    css_caso_id: s.casoId,
    css_fecha: s.fecha.toISOString().slice(0, 10),
    css_nota: s.nota,
    css_trabajador_social: s.trabajadorSocial,
  };
}

// ── Derivaciones a redes de apoyo / instituciones ─────────────────────

async function crearDerivacion(casoId, { institucion, motivo }) {
  const caso = await prisma.casoSocial.findUnique({ where: { id: Number(casoId) } });
  if (!caso) {
    throw new ApiError(404, 'caso_no_encontrado', 'El caso social no existe');
  }
  const creada = await prisma.casoSocialDerivacion.create({
    data: { casoId: caso.id, institucion, motivo, estado: 'pendiente' },
  });
  return mapDerivacion(creada);
}

async function actualizarDerivacion(id, estado) {
  if (!['pendiente', 'atendida'].includes(estado)) {
    throw new ApiError(400, 'estado_invalido', 'estado debe ser pendiente o atendida');
  }
  const existente = await prisma.casoSocialDerivacion.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'derivacion_no_encontrada', 'La derivación no existe');
  }
  const actualizada = await prisma.casoSocialDerivacion.update({ where: { id: Number(id) }, data: { estado } });
  return mapDerivacion(actualizada);
}

function mapDerivacion(d) {
  return {
    csd_id: d.id,
    csd_caso_id: d.casoId,
    csd_institucion: d.institucion,
    csd_motivo: d.motivo,
    csd_fecha: d.fecha.toISOString().slice(0, 10),
    csd_estado: d.estado,
  };
}

module.exports = {
  listar, obtener, crear, actualizarEstado,
  agregarSeguimiento,
  crearDerivacion, actualizarDerivacion,
};
