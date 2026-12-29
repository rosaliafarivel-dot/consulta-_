const prisma = require('../../config/prisma-client');

function mayus(v) {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').toUpperCase() : v;
}

async function listar({ especialidadId } = {}) {
  const where = especialidadId ? { especialidadId: Number(especialidadId) } : {};
  const registros = await prisma.consultorio.findMany({ where, orderBy: { id: 'asc' } });
  return registros.map(mapConsultorio);
}

async function crear(datos) {
  const registro = await prisma.consultorio.create({
    data: {
      nombre: mayus(datos.cns_nombre),
      establecimientoId: Number(datos.cns_establecimiento_id) || 1,
      especialidadId: Number(datos.cns_especialidad_id),
      piso: Number(datos.cns_piso) || 1,
      numero: mayus(datos.cns_numero),
      activo: datos.cns_activo ?? true,
    },
  });
  return mapConsultorio(registro);
}

async function actualizar(id, datos) {
  const actual = await prisma.consultorio.findUnique({ where: { id: Number(id) } });
  if (!actual) {
    const ApiError = require('../../utils/api-error');
    throw new ApiError(404, 'consultorio_no_encontrado', 'El consultorio no existe');
  }
  const registro = await prisma.consultorio.update({
    where: { id: Number(id) },
    data: {
      nombre: datos.cns_nombre !== undefined ? mayus(datos.cns_nombre) : actual.nombre,
      especialidadId: datos.cns_especialidad_id != null ? Number(datos.cns_especialidad_id) : actual.especialidadId,
      piso: datos.cns_piso != null ? Number(datos.cns_piso) : actual.piso,
      numero: datos.cns_numero !== undefined ? mayus(datos.cns_numero) : actual.numero,
      activo: datos.cns_activo !== undefined ? Boolean(datos.cns_activo) : actual.activo,
    },
  });
  return mapConsultorio(registro);
}

function mapConsultorio(c) {
  return {
    cns_id: c.id,
    cns_nombre: c.nombre,
    cns_establecimiento_id: c.establecimientoId,
    cns_sede_id: c.sedeId ?? c.establecimientoId,
    cns_especialidad_id: c.especialidadId,
    cns_piso: c.piso,
    cns_numero: c.numero,
    cns_activo: c.activo,
  };
}

module.exports = { listar, crear, actualizar, mapConsultorio };
