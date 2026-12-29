const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const hl7Service = require('../hl7/hl7.service');
const { randomBytes } = require('node:crypto');

async function listar({ pacienteId, reservaId, reservaIds } = {}) {
  const where = {};
  if (pacienteId != null && String(pacienteId).trim() !== '') {
    const pid = Number(pacienteId);
    if (Number.isSafeInteger(pid) && pid > 0) where.pacienteId = pid;
  }
  if (reservaId != null && String(reservaId).trim() !== '') {
    const rid = Number(reservaId);
    if (Number.isSafeInteger(rid) && rid > 0) where.reservaId = rid;
  }
  if (reservaIds) {
    const lista = (Array.isArray(reservaIds) ? reservaIds : String(reservaIds).split(','))
      .map((v) => Number(String(v).trim()))
      .filter((n) => Number.isSafeInteger(n) && n > 0);
    if (lista.length === 0) return [];
    where.reservaId = { in: lista };
  }
  const registros = await prisma.prescripcion.findMany({
    where: Object.keys(where).length ? where : undefined,
    include: { items: true },
    orderBy: { id: 'asc' },
  });
  return registros.map(mapPrescripcion);
}

async function buscarPorCodigo(codigo) {
  const registro = await prisma.prescripcion.findUnique({
    where: { codigo: codigo.trim().toUpperCase() },
    include: { items: true },
  });
  return registro ? mapPrescripcion(registro) : null;
}

async function emitir({ prs_paciente_id, prs_reserva_id, prs_nota_consulta_id, prs_paciente_nombre, prs_medico_nombre, prs_diagnostico_id, prs_items, fichajeReservaId }) {
  if (!Array.isArray(prs_items) || prs_items.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'La prescripción debe tener al menos un ítem');
  }

  const creada = await prisma.$transaction(async (tx) => {
    const anio = new Date().getFullYear();
    let correlativo = null;
    if (!fichajeReservaId) {
      // Serializa la asignación del correlativo. COUNT + 1 podía generar el
      // mismo código si dos médicos emitían una receta al mismo tiempo.
      // La función devuelve VOID; el SELECT exterior devuelve un entero para
      // que Prisma pueda deserializar el resultado del bloqueo.
      await tx.$queryRaw`SELECT 1 WHERE pg_advisory_xact_lock(hashtext('integra:prescripcion:correlativo'), 1) IS NULL`;
      const [fila] = await tx.$queryRaw`
        SELECT COALESCE(MAX(SPLIT_PART(prs_codigo, '-', 3)::bigint), 0) + 1 AS siguiente
        FROM prescripciones
        WHERE SPLIT_PART(prs_codigo, '-', 3) ~ '^[0-9]+$'
      `;
      correlativo = String(fila.siguiente).padStart(5, '0');
    }
    const codigo = fichajeReservaId
      ? `RX-${anio}-F-${Number(fichajeReservaId)}-${randomBytes(4).toString('hex').toUpperCase()}`
      : `RX-${anio}-${correlativo}`;

    const prescripcion = await tx.prescripcion.create({
      data: {
        codigo,
        pacienteId: prs_paciente_id ?? null,
        reservaId: prs_reserva_id != null ? Number(prs_reserva_id) : null,
        notaConsultaId: prs_nota_consulta_id != null ? Number(prs_nota_consulta_id) : null,
        pacienteNombre: prs_paciente_nombre,
        medicoNombre: prs_medico_nombre,
        diagnosticoId: prs_diagnostico_id ?? null,
        fichajeReservaId: fichajeReservaId != null ? Number(fichajeReservaId) : null,
        fecha: new Date(),
        estado: 'emitida',
        items: {
          create: prs_items.map((item) => ({
            medicamentoId: item.itp_medicamento_id ?? null,
            medicamentoNombre: item.itp_medicamento_nombre,
            dosis: item.itp_dosis,
            frecuencia: item.itp_frecuencia,
            duracion: item.itp_duracion,
            via: item.itp_via,
            cantidadTotal: item.itp_cantidad_total ? String(item.itp_cantidad_total).trim() : null,
            indicaciones: item.itp_indicaciones ? String(item.itp_indicaciones).trim() : null,
          })),
        },
      },
      include: { items: true },
    });

    return prescripcion;
  });

  // El generador necesita los nombres de campo crudos de Prisma (medicamentoNombre,
  // dosis, via, frecuencia), no la forma prs_/itp_ que expone mapPrescripcion().
  hl7Service.generarRdeO11Prescripcion(creada).catch(() => {});

  return mapPrescripcion(creada);
}

/**
 * Dispensa la prescripción: por cada ítem con medicamento catalogado, descuenta
 * una unidad del lote de inventario más próximo a vencer con existencia
 * disponible (no hay campo de cantidad en el ítem, así que la unidad es "una
 * dispensación de ese medicamento"). Si algún medicamento no tiene stock,
 * rechaza toda la operación — antes esto no verificaba ni tocaba inventario.
 */
async function marcarDispensada(id) {
  const existente = await prisma.prescripcion.findUnique({ where: { id: Number(id) }, include: { items: true } });
  if (!existente) {
    throw new ApiError(404, 'prescripcion_no_encontrada', 'La prescripción no existe');
  }
  if (existente.estado === 'dispensada') {
    throw new ApiError(409, 'ya_dispensada', 'La prescripción ya fue dispensada');
  }

  await prisma.$transaction(async (tx) => {
    for (const item of existente.items) {
      if (!item.medicamentoId) continue; // medicamento sin catalogar: no se puede validar stock
      const lote = await tx.inventario.findFirst({
        where: { medicamentoId: item.medicamentoId, existencia: { gt: 0 } },
        orderBy: { fechaVencimiento: 'asc' },
      });
      if (!lote) {
        throw new ApiError(409, 'sin_stock', `Sin stock disponible para ${item.medicamentoNombre}`);
      }
      // Decremento condicional atómico: exige que la existencia siga siendo >= 1 en el
      // momento del update. Bajo doble-click/concurrencia, si otra dispensación ya
      // consumió esa unidad entre el findFirst y este update, count === 0 y abortamos
      // en vez de dejar la existencia en negativo o descontar de más.
      const resultado = await tx.inventario.updateMany({
        where: { id: lote.id, existencia: { gte: 1 } },
        data: { existencia: { decrement: 1 } },
      });
      if (resultado.count === 0) {
        throw new ApiError(409, 'sin_stock', `Sin stock disponible para ${item.medicamentoNombre}`);
      }
    }
    // Transición de estado también atómica: evita que dos "marcar dispensada" concurrentes
    // sobre la misma prescripción descuenten inventario dos veces.
    const transicion = await tx.prescripcion.updateMany({
      where: { id: existente.id, estado: { not: 'dispensada' } },
      data: { estado: 'dispensada' },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'ya_dispensada', 'La prescripción ya fue dispensada');
    }
  });

  const actualizada = await prisma.prescripcion.findUnique({ where: { id: existente.id }, include: { items: true } });
  return mapPrescripcion(actualizada);
}

function mapPrescripcion(p) {
  return {
    prs_id: p.id,
    prs_codigo: p.codigo,
    prs_paciente_id: p.pacienteId,
    prs_reserva_id: p.reservaId ?? null,
    prs_nota_consulta_id: p.notaConsultaId ?? null,
    prs_paciente_nombre: p.pacienteNombre,
    prs_medico_nombre: p.medicoNombre,
    prs_diagnostico_id: p.diagnosticoId,
    prs_fecha: p.fecha.toISOString().slice(0, 10),
    prs_estado: p.estado,
    prs_items: p.items.map((item) => ({
      itp_medicamento_id: item.medicamentoId,
      itp_medicamento_nombre: item.medicamentoNombre,
      itp_dosis: item.dosis,
      itp_frecuencia: item.frecuencia,
      itp_duracion: item.duracion,
      itp_via: item.via,
      itp_cantidad_total: item.cantidadTotal ?? null,
      itp_indicaciones: item.indicaciones ?? null,
    })),
  };
}

module.exports = { listar, buscarPorCodigo, emitir, marcarDispensada, mapPrescripcion };
