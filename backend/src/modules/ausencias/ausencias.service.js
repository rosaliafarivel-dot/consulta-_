const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const TIPOS = ['permiso', 'enfermedad', 'capacitacion', 'otro'];
function fechaValida(valor) {
  const texto = valor instanceof Date ? valor.toISOString().slice(0, 10) : String(valor ?? '');
  const fecha = new Date(texto);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto) || !Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== texto) {
    throw new ApiError(400, 'fecha_invalida', 'Ingrese una fecha válida para la ausencia');
  }
  return fecha;
}
function validarPeriodo(desde, hasta, tipo) {
  if (hasta < desde) throw new ApiError(400, 'rango_invalido', 'La fecha final no puede ser anterior a la fecha inicial');
  if (!TIPOS.includes(tipo)) throw new ApiError(400, 'tipo_invalido', 'Seleccione un tipo de ausencia válido');
}

async function listar() {
  const registros = await prisma.ausencia.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapAusencia);
}

async function crear({ aus_medico_id, aus_fecha_desde, aus_fecha_hasta, aus_tipo, aus_motivo }) {
  const medicoId = Number(aus_medico_id);
  if (!Number.isSafeInteger(medicoId) || medicoId < 1) throw new ApiError(400, 'medico_invalido', 'Seleccione un médico válido');
  const fechaDesde = fechaValida(aus_fecha_desde), fechaHasta = fechaValida(aus_fecha_hasta);
  validarPeriodo(fechaDesde, fechaHasta, aus_tipo);
  const medico = await prisma.medico.findUnique({ where: { id: medicoId } });
  if (!medico) throw new ApiError(404, 'medico_no_encontrado', 'El médico no existe en esta sucursal');
  const creada = await prisma.ausencia.create({
    data: {
      medicoId,
      fechaDesde,
      fechaHasta,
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
  if (datos.aus_medico_id !== undefined && Number(datos.aus_medico_id) !== existente.medicoId) {
    throw new ApiError(400, 'campo_no_editable', 'El médico no se puede cambiar en una ausencia registrada');
  }
  if (datos.aus_fecha_desde !== undefined && fechaValida(datos.aus_fecha_desde).getTime() !== existente.fechaDesde.getTime()) {
    throw new ApiError(400, 'campo_no_editable', 'La fecha inicial no se puede cambiar en una ausencia registrada');
  }
  if (datos.aus_fecha_hasta !== undefined) data.fechaHasta = fechaValida(datos.aus_fecha_hasta);
  if (datos.aus_tipo !== undefined) data.tipo = datos.aus_tipo;
  if (datos.aus_motivo !== undefined) data.motivo = datos.aus_motivo;

  validarPeriodo(existente.fechaDesde, data.fechaHasta ?? existente.fechaHasta, data.tipo ?? existente.tipo);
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
