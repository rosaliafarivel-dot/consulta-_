const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ESTADOS_VALIDOS = ['pendiente', 'confirmada', 'anulada'];
const DIAS_VENCIMIENTO_DEFECTO = 365 * 2;

async function listarCabeceras() {
  const registros = await prisma.remisionCabecera.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapCabecera);
}

async function listarDetalles() {
  const registros = await prisma.remisionDetalle.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapDetalle);
}

async function crear({ rmc_almacen_id, rmc_tipo, rmc_fecha, rmc_destino, rmc_farmacia_destino_id, rmc_observaciones, items }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'La remisión debe tener al menos una línea de detalle');
  }

  const cabecera = await prisma.$transaction(async (tx) => {
    const total = await tx.remisionCabecera.count();
    const codigo = `REM-${new Date().getFullYear()}-${String(total + 1).padStart(3, '0')}`;

    return tx.remisionCabecera.create({
      data: {
        codigo,
        almacenId: rmc_almacen_id,
        tipo: rmc_tipo,
        fecha: rmc_fecha ? new Date(rmc_fecha) : new Date(),
        destino: rmc_destino ?? '',
        farmaciaDestinoId: rmc_farmacia_destino_id ?? null,
        observaciones: rmc_observaciones ?? '',
        estado: 'pendiente',
        detalles: {
          create: items.map((item) => ({
            medicamentoId: item.rmd_medicamento_id,
            cantidad: item.rmd_cantidad,
            lote: item.rmd_lote ?? '',
          })),
        },
      },
      include: { detalles: true },
    });
  });

  return mapCabecera(cabecera);
}

/**
 * Al confirmar una remisión con farmacia de destino, cada línea repone el
 * inventario real de esa farmacia (por medicamento+lote) — antes esto nunca
 * pasaba: Almacenes y el inventario de Farmacia eran dos números
 * completamente desconectados (dispensar() descontaba de un stock que nada
 * en Almacenes reponía).
 */
async function actualizarEstado(id, estado) {
  if (!ESTADOS_VALIDOS.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}`);
  }
  const existente = await prisma.remisionCabecera.findUnique({ where: { id: Number(id) }, include: { detalles: true } });
  if (!existente) {
    throw new ApiError(404, 'remision_no_encontrada', 'La remisión no existe');
  }
  if (existente.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'Solo una remisión pendiente puede cambiar de estado');
  }

  const actualizada = await prisma.$transaction(async (tx) => {
    // Verificación y transición atómicas: dos confirmaciones concurrentes de la misma
    // remisión solo dejan que una updateMany afecte una fila (count === 1); la otra
    // aborta antes de tocar Inventario, evitando duplicar el incremento de existencia.
    const transicion = await tx.remisionCabecera.updateMany({
      where: { id: existente.id, estado: 'pendiente' },
      data: { estado },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'Solo una remisión pendiente puede cambiar de estado');
    }

    if (estado === 'confirmada' && existente.farmaciaDestinoId) {
      for (const detalle of existente.detalles) {
        const lote = await tx.inventario.findFirst({
          where: { medicamentoId: detalle.medicamentoId, farmaciaId: existente.farmaciaDestinoId, lote: detalle.lote },
        });
        if (lote) {
          await tx.inventario.update({ where: { id: lote.id }, data: { existencia: { increment: detalle.cantidad } } });
        } else {
          const origen = await tx.ingresoDetalle.findFirst({
            where: { medicamentoId: detalle.medicamentoId, lote: detalle.lote },
            orderBy: { id: 'desc' },
          });
          const fechaVencimiento = origen?.fechaVencimiento
            ?? new Date(Date.now() + DIAS_VENCIMIENTO_DEFECTO * 24 * 60 * 60 * 1000);
          await tx.inventario.create({
            data: {
              medicamentoId: detalle.medicamentoId,
              farmaciaId: existente.farmaciaDestinoId,
              existencia: detalle.cantidad,
              stockMinimo: 10,
              stockMaximo: Math.max(detalle.cantidad * 10, 100),
              lote: detalle.lote,
              fechaVencimiento,
              proveedor: 'Remisión interna de almacén',
            },
          });
        }
      }
    }
    return tx.remisionCabecera.findUnique({ where: { id: existente.id }, include: { detalles: true } });
  });

  return mapCabecera(actualizada);
}

/** Agrega una línea a una remisión que aún no fue confirmada. */
async function agregarDetalle(cabeceraId, { rmd_medicamento_id, rmd_cantidad, rmd_lote }) {
  const cabecera = await prisma.remisionCabecera.findUnique({ where: { id: Number(cabeceraId) } });
  if (!cabecera) {
    throw new ApiError(404, 'remision_no_encontrada', 'La remisión no existe');
  }
  if (cabecera.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'Solo se pueden agregar líneas a una remisión pendiente');
  }
  const creado = await prisma.remisionDetalle.create({
    data: { cabeceraId: cabecera.id, medicamentoId: rmd_medicamento_id, cantidad: rmd_cantidad, lote: rmd_lote ?? '' },
  });
  return mapDetalle(creado);
}

/** Elimina una línea de una remisión que aún no fue confirmada. */
async function eliminarDetalle(detalleId) {
  const detalle = await prisma.remisionDetalle.findUnique({ where: { id: Number(detalleId) }, include: { cabecera: true } });
  if (!detalle) {
    throw new ApiError(404, 'detalle_no_encontrado', 'La línea de detalle no existe');
  }
  if (detalle.cabecera.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'Solo se pueden eliminar líneas de una remisión pendiente');
  }
  await prisma.remisionDetalle.delete({ where: { id: detalle.id } });
}

function mapCabecera(c) {
  return {
    rmc_id: c.id,
    rmc_codigo: c.codigo,
    rmc_almacen_id: c.almacenId,
    rmc_tipo: c.tipo,
    rmc_fecha: c.fecha.toISOString().slice(0, 10),
    rmc_destino: c.destino,
    rmc_farmacia_destino_id: c.farmaciaDestinoId,
    rmc_observaciones: c.observaciones,
    rmc_estado: c.estado,
  };
}

function mapDetalle(d) {
  return {
    rmd_id: d.id,
    rmd_cabecera_id: d.cabeceraId,
    rmd_medicamento_id: d.medicamentoId,
    rmd_cantidad: d.cantidad,
    rmd_lote: d.lote,
  };
}

module.exports = { listarCabeceras, listarDetalles, crear, actualizarEstado, agregarDetalle, eliminarDetalle, mapCabecera, mapDetalle };
