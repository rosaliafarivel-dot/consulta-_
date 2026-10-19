const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ESTADOS_VALIDOS = ['reportado', 'investigando', 'cerrado'];

async function listar() {
  const registros = await prisma.reaccionAdversa.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapReaccion);
}

async function crear({ paciente, medicamentoId, reaccion, gravedad, descripcion, prescripcionId }) {
  const medicamento = await prisma.medicamento.findUnique({ where: { id: Number(medicamentoId) } });
  if (!medicamento) {
    throw new ApiError(404, 'medicamento_no_encontrado', 'El medicamento no existe');
  }
  const creada = await prisma.reaccionAdversa.create({
    data: {
      paciente,
      medicamentoId: medicamento.id,
      prescripcionId: prescripcionId ? Number(prescripcionId) : null,
      reaccion,
      gravedad,
      descripcion,
      estado: 'reportado',
      notasSeguimiento: '',
    },
  });
  return mapReaccion(creada);
}

async function actualizarSeguimiento(id, { estado, notasSeguimiento }) {
  if (estado !== undefined && !ESTADOS_VALIDOS.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}`);
  }
  const existente = await prisma.reaccionAdversa.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'reaccion_no_encontrada', 'La reacción adversa no existe');
  }
  const actualizada = await prisma.reaccionAdversa.update({
    where: { id: existente.id },
    data: {
      estado: estado ?? existente.estado,
      notasSeguimiento: notasSeguimiento ?? existente.notasSeguimiento,
    },
  });
  return mapReaccion(actualizada);
}

function mapReaccion(r) {
  return {
    rva_id: r.id,
    rva_paciente: r.paciente,
    rva_medicamento_id: r.medicamentoId,
    rva_prescripcion_id: r.prescripcionId,
    rva_reaccion: r.reaccion,
    rva_gravedad: r.gravedad,
    rva_descripcion: r.descripcion,
    rva_fecha: r.fecha.toISOString().slice(0, 10),
    rva_estado: r.estado,
    rva_notas_seguimiento: r.notasSeguimiento,
  };
}

module.exports = { listar, crear, actualizarSeguimiento, mapReaccion };
