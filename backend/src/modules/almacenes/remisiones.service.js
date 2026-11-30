const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const stock = require('./stock.service');
const bitacora = require('./bitacora.service');

const ESTADOS_VALIDOS = ['pendiente', 'confirmada', 'anulada'];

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

  const actor = bitacora.actor();
  const cabecera = await prisma.$transaction(async (tx) => {
    const total = await tx.remisionCabecera.count();
    const codigo = `REM-${new Date().getFullYear()}-${String(total + 1).padStart(3, '0')}`;

    const creada = await tx.remisionCabecera.create({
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
    await bitacora.registrar(tx, {
      actor, accion: 'remision.crear', entidad: 'remision', entidadId: creada.id, documento: creada.codigo, almacenId: creada.almacenId,
      resumen: `Remisión ${creada.codigo} creada (${rmc_tipo}, ${items.length} línea(s)) hacia ${rmc_destino || 'destino sin indicar'}`,
      datos: { tipo: rmc_tipo, destino: rmc_destino ?? '', farmaciaDestinoId: rmc_farmacia_destino_id ?? null, lineas: items.length },
    });
    return creada;
  });

  return mapCabecera(cabecera);
}

/**
 * Al confirmar una remisión sale el stock del almacén de origen (FIFO por vencimiento, o del
 * lote indicado en la línea) y, si hay farmacia de destino, cada lote consumido repone el
 * inventario real de esa farmacia con su vencimiento verdadero. Todo en una sola transacción:
 * si falta stock en alguna línea (409 stock_insuficiente) no se mueve nada.
 * Antes Almacenes y el inventario de Farmacia eran dos números desconectados.
 */
async function actualizarEstado(id, estado, usuarioId) {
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

  const actor = bitacora.actor();
  const usuario = estado === 'confirmada' ? await stock.nombreUsuario(usuarioId) : '';
  const actualizada = await prisma.$transaction(async (tx) => {
    // Verificación y transición atómicas: dos confirmaciones concurrentes de la misma
    // remisión solo dejan que una updateMany afecte una fila (count === 1); la otra
    // aborta antes de tocar stock, evitando descontar o incrementar dos veces.
    const transicion = await tx.remisionCabecera.updateMany({
      where: { id: existente.id, estado: 'pendiente' },
      data: { estado },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'Solo una remisión pendiente puede cambiar de estado');
    }

    const despachado = [];
    if (estado === 'confirmada') {
      for (const detalle of existente.detalles) {
        const consumidos = await stock.descontarFIFO(tx, {
          almacenId: existente.almacenId,
          medicamentoId: detalle.medicamentoId,
          cantidad: detalle.cantidad,
          lote: detalle.lote || null,
          tipo: 'remision',
          documento: existente.codigo,
          usuario,
          observaciones: existente.destino ? `Destino: ${existente.destino}` : '',
        });
        for (const c of consumidos) despachado.push({ medicamentoId: detalle.medicamentoId, lote: c.lote.lote, cantidad: c.tomado });
        if (!existente.farmaciaDestinoId) continue;

        for (const { lote: origen, tomado } of consumidos) {
          const enFarmacia = await tx.inventario.findFirst({
            where: { medicamentoId: detalle.medicamentoId, farmaciaId: existente.farmaciaDestinoId, lote: origen.lote },
          });
          if (enFarmacia) {
            await tx.inventario.update({ where: { id: enFarmacia.id }, data: { existencia: { increment: tomado } } });
          } else {
            await tx.inventario.create({
              data: {
                medicamentoId: detalle.medicamentoId,
                farmaciaId: existente.farmaciaDestinoId,
                existencia: tomado,
                stockMinimo: 10,
                stockMaximo: Math.max(tomado * 10, 100),
                lote: origen.lote,
                fechaVencimiento: origen.fechaVencimiento,
                proveedor: origen.proveedor?.nombre ?? 'Remisión interna de almacén',
              },
            });
          }
        }
      }
    }
    await bitacora.registrar(tx, {
      actor, usuario, accion: estado === 'confirmada' ? 'remision.confirmar' : 'remision.anular', entidad: 'remision',
      entidadId: existente.id, documento: existente.codigo, almacenId: existente.almacenId,
      resumen: estado === 'confirmada'
        ? `Remisión ${existente.codigo} confirmada: salieron ${despachado.reduce((s, x) => s + x.cantidad, 0)} unidad(es) hacia ${existente.destino || 'destino sin indicar'}`
        : `Remisión ${existente.codigo} anulada`,
      datos: { destino: existente.destino, farmaciaDestinoId: existente.farmaciaDestinoId, lotes: despachado },
    });
    return tx.remisionCabecera.findUnique({ where: { id: existente.id }, include: { detalles: true } });
  }, { timeout: 20000 });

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
  const actor = bitacora.actor();
  const creado = await prisma.$transaction(async (tx) => {
    const d = await tx.remisionDetalle.create({
      data: { cabeceraId: cabecera.id, medicamentoId: rmd_medicamento_id, cantidad: rmd_cantidad, lote: rmd_lote ?? '' },
    });
    await bitacora.registrar(tx, {
      actor, accion: 'remision.linea_agregar', entidad: 'remision', entidadId: cabecera.id, documento: cabecera.codigo, almacenId: cabecera.almacenId,
      resumen: `Línea agregada a la remisión ${cabecera.codigo}: ${rmd_cantidad} u. del medicamento #${rmd_medicamento_id}`,
      datos: { medicamentoId: rmd_medicamento_id, cantidad: rmd_cantidad, lote: rmd_lote ?? '' },
    });
    return d;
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
  const actor = bitacora.actor();
  await prisma.$transaction(async (tx) => {
    await tx.remisionDetalle.delete({ where: { id: detalle.id } });
    await bitacora.registrar(tx, {
      actor, accion: 'remision.linea_eliminar', entidad: 'remision', entidadId: detalle.cabeceraId, documento: detalle.cabecera.codigo, almacenId: detalle.cabecera.almacenId,
      resumen: `Línea eliminada de la remisión ${detalle.cabecera.codigo}: ${detalle.cantidad} u. del medicamento #${detalle.medicamentoId}`,
      datos: { medicamentoId: detalle.medicamentoId, cantidad: detalle.cantidad, lote: detalle.lote },
    });
  });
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
