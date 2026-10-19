const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

async function listar() {
  const registros = await prisma.ausencia.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapAusencia);
}

async function crear({ aus_medico_id, aus_fecha_desde, aus_fecha_hasta, aus_tipo, aus_motivo }) {
  const creada = await prisma.ausencia.create({
    data: {
      medicoId: aus_medico_id,
      fechaDesde: new Date(aus_fecha_desde),
      fechaHasta: new Date(aus_fecha_hasta),
      tipo: aus_tipo,
      motivo: aus_motivo ?? '',
    },
  });
  return mapAusencia(creada);
}

async function actualizar(id, datos) {
  const existente = await prisma.ausencia.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'ausencia_no_encontrada', 'La ausencia no existe');
  }
  const data = {};
  if (datos.aus_medico_id !== undefined) data.medicoId = datos.aus_medico_id;
  if (datos.aus_fecha_desde !== undefined) data.fechaDesde = new Date(datos.aus_fecha_desde);
  if (datos.aus_fecha_hasta !== undefined) data.fechaHasta = new Date(datos.aus_fecha_hasta);
  if (datos.aus_tipo !== undefined) data.tipo = datos.aus_tipo;
  if (datos.aus_motivo !== undefined) data.motivo = datos.aus_motivo;

  const actualizada = await prisma.ausencia.update({ where: { id: Number(id) }, data });
  return mapAusencia(actualizada);
}

async function eliminar(id) {
  const existente = await prisma.ausencia.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'ausencia_no_encontrada', 'La ausencia no existe');
  }
  await prisma.ausencia.delete({ where: { id: Number(id) } });
}

function mapAusencia(a) {
  return {
    aus_id: a.id,
    aus_medico_id: a.medicoId,
    aus_fecha_desde: a.fechaDesde.toISOString().slice(0, 10),
    aus_fecha_hasta: a.fechaHasta.toISOString().slice(0, 10),
    aus_tipo: a.tipo,
    aus_motivo: a.motivo,
  };
}

module.exports = { listar, crear, actualizar, eliminar, mapAusencia };
