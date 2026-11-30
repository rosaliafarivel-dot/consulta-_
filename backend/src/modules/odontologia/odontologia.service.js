const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { porCi } = require('../../utils/filtro-ci');

async function listarConsultas(filtro = {}) {
  let where = porCi(filtro);
  if ('personaId' in filtro) {
    const personaId = Number(filtro.personaId);
    if (!Number.isSafeInteger(personaId) || personaId < 1) throw new ApiError(400, 'persona_invalida', 'Identificador de paciente inválido');
    where = { personaId };
  }
  const registros = await prisma.consultaOdontologica.findMany({
    where,
    orderBy: { id: 'desc' },
    include: { odontologo: true },
  });
  return registros.map(mapConsulta);
}

async function obtenerConsulta(id) {
  const consulta = await prisma.consultaOdontologica.findUnique({
    where: { id: Number(id) },
    include: { odontologo: true },
  });
  if (!consulta) {
    throw new ApiError(404, 'consulta_no_encontrada', 'La consulta odontológica no existe');
  }
  return mapConsulta(consulta);
}

const ESTADOS_PIEZA = ['sano', 'caries', 'obturado', 'ausente', 'extraccion_indicada'];

/** Normaliza y valida el arreglo `[{ pieza, estado }]` que llega del cliente. */
function normalizarOdontograma(odontograma) {
  if (odontograma === undefined || odontograma === null) return [];
  if (!Array.isArray(odontograma)) {
    throw new ApiError(400, 'odontograma_invalido', 'El odontograma debe ser un arreglo de piezas');
  }

  const porPieza = new Map();
  for (const item of odontograma) {
    const numeroPieza = Number(item?.pieza);
    if (!Number.isInteger(numeroPieza) || numeroPieza < 1 || numeroPieza > 32) {
      throw new ApiError(400, 'pieza_invalida', 'La pieza dental debe ser un número entre 1 y 32');
    }
    const estado = String(item?.estado ?? '').trim();
    if (!ESTADOS_PIEZA.includes(estado)) {
      throw new ApiError(400, 'estado_pieza_invalido',
        `El estado de la pieza debe ser uno de: ${ESTADOS_PIEZA.join(', ')}`);
    }
    // La última entrada gana: el cliente puede mandar la misma pieza repetida.
    porPieza.set(numeroPieza, { pieza: numeroPieza, estado });
  }
  return [...porPieza.values()].sort((a, b) => a.pieza - b.pieza);
}

async function crearConsulta({
  personaId, ci, paciente, odontologoId, motivo, diagnostico,
  odontograma, reservaId, notaConsultaId,
}) {
  if (!ci || !String(ci).trim()) {
    throw new ApiError(400, 'ci_requerido', 'El CI del paciente es obligatorio');
  }
  if (!paciente || !String(paciente).trim()) {
    throw new ApiError(400, 'paciente_requerido', 'El nombre del paciente es obligatorio');
  }
  if (!motivo || !String(motivo).trim()) {
    throw new ApiError(400, 'motivo_requerido', 'El motivo de la consulta es obligatorio');
  }
  if (!diagnostico || !String(diagnostico).trim()) {
    throw new ApiError(400, 'diagnostico_requerido', 'El diagnóstico es obligatorio');
  }
  const creado = await prisma.consultaOdontologica.create({
    data: {
      personaId: personaId ?? null,
      ci: String(ci).trim(),
      paciente: String(paciente).trim(),
      odontologoId: odontologoId ?? null,
      motivo: String(motivo).trim(),
      diagnostico: String(diagnostico).trim(),
      odontograma: normalizarOdontograma(odontograma),
      reservaId: reservaId ? Number(reservaId) : null,
      notaConsultaId: notaConsultaId ? Number(notaConsultaId) : null,
      estado: 'atendida',
    },
    include: { odontologo: true },
  });
  return mapConsulta(creado);
}

/** Actualiza (o agrega) el estado de una pieza dental en el odontograma. */
async function actualizarOdontograma(id, { pieza, estado }) {
  const registro = await prisma.consultaOdontologica.findUnique({ where: { id: Number(id) } });
  if (!registro) {
    throw new ApiError(404, 'consulta_no_encontrada', 'La consulta odontológica no existe');
  }
  const numeroPieza = Number(pieza);
  if (!Number.isInteger(numeroPieza) || numeroPieza < 1 || numeroPieza > 32) {
    throw new ApiError(400, 'pieza_invalida', 'La pieza dental debe ser un número entre 1 y 32');
  }
  if (!estado || !String(estado).trim()) {
    throw new ApiError(400, 'estado_requerido', 'El estado de la pieza es obligatorio');
  }
  const odontograma = Array.isArray(registro.odontograma) ? [...registro.odontograma] : [];
  const indice = odontograma.findIndex((item) => Number(item.pieza) === numeroPieza);
  if (indice >= 0) {
    odontograma[indice] = { ...odontograma[indice], pieza: numeroPieza, estado: String(estado).trim() };
  } else {
    odontograma.push({ pieza: numeroPieza, estado: String(estado).trim() });
  }
  const actualizado = await prisma.consultaOdontologica.update({
    where: { id: registro.id },
    data: { odontograma },
    include: { odontologo: true },
  });
  return mapConsulta(actualizado);
}

/** Actualiza los procedimientos realizados y/o el diagnóstico de cierre de la consulta. */
async function actualizarProcedimientos(id, { procedimientosRealizados, diagnostico }) {
  const registro = await prisma.consultaOdontologica.findUnique({ where: { id: Number(id) } });
  if (!registro) {
    throw new ApiError(404, 'consulta_no_encontrada', 'La consulta odontológica no existe');
  }
  const data = {};
  if (procedimientosRealizados !== undefined) data.procedimientosRealizados = procedimientosRealizados || null;
  if (diagnostico !== undefined && String(diagnostico).trim()) data.diagnostico = String(diagnostico).trim();
  const actualizado = await prisma.consultaOdontologica.update({
    where: { id: registro.id },
    data,
    include: { odontologo: true },
  });
  return mapConsulta(actualizado);
}

function mapConsulta(c) {
  return {
    cod_id: c.id,
    cod_persona_id: c.personaId,
    cod_reserva_id: c.reservaId,
    cod_nota_consulta_id: c.notaConsultaId,
    cod_ci: c.ci,
    cod_paciente: c.paciente,
    cod_odontologo_id: c.odontologoId,
    cod_odontologo_nombre: c.odontologo ? `${c.odontologo.nombre} ${c.odontologo.apellidoPaterno}`.trim() : null,
    cod_fecha: c.fecha.toISOString().slice(0, 10),
    cod_motivo: c.motivo,
    cod_diagnostico: c.diagnostico,
    cod_procedimientos_realizados: c.procedimientosRealizados,
    cod_odontograma: Array.isArray(c.odontograma) ? c.odontograma : [],
    cod_estado: c.estado,
  };
}

module.exports = {
  listarConsultas,
  obtenerConsulta,
  crearConsulta,
  actualizarOdontograma,
  actualizarProcedimientos,
};
