const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const ESTADOS_VALIDOS = ['pendiente', 'confirmado', 'anulado'];

async function listarCabeceras() {
  const registros = await prisma.ingresoCabecera.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapCabecera);
}

async function listarDetalles() {
  const registros = await prisma.ingresoDetalle.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapDetalle);
}

async function crear({ igc_almacen_id, igc_tipo, igc_fecha, igc_proveedor, igc_observaciones, items }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'El ingreso debe tener al menos una línea de detalle');
  }

  const cabecera = await prisma.$transaction(async (tx) => {
    const total = await tx.ingresoCabecera.count();
    const codigo = `ING-${new Date().getFullYear()}-${String(total + 1).padStart(3, '0')}`;

    return tx.ingresoCabecera.create({
      data: {
        codigo,
        almacenId: igc_almacen_id,
        tipo: igc_tipo,
        fecha: igc_fecha ? new Date(igc_fecha) : new Date(),
        proveedor: igc_proveedor ?? '',
        observaciones: igc_observaciones ?? '',
        estado: 'pendiente',
        detalles: {
          create: items.map((item) => ({
            medicamentoId: item.igd_medicamento_id,
            cantidad: item.igd_cantidad,
            lote: item.igd_lote ?? '',
            fechaVencimiento: new Date(item.igd_fecha_vencimiento),
          })),
        },
      },
      include: { detalles: true },
    });
  });

  return mapCabecera(cabecera);
}

async function actualizarEstado(id, estado) {
  if (!ESTADOS_VALIDOS.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}`);
  }
  const existente = await prisma.ingresoCabecera.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'ingreso_no_encontrado', 'El ingreso no existe');
  }
  const actualizada = await prisma.ingresoCabecera.update({ where: { id: Number(id) }, data: { estado } });
  return mapCabecera(actualizada);
}

/** Agrega una línea a un ingreso que aún no fue confirmado. */
async function agregarDetalle(cabeceraId, { igd_medicamento_id, igd_cantidad, igd_lote, igd_fecha_vencimiento }) {
  const cabecera = await prisma.ingresoCabecera.findUnique({ where: { id: Number(cabeceraId) } });
  if (!cabecera) {
    throw new ApiError(404, 'ingreso_no_encontrado', 'El ingreso no existe');
  }
  if (cabecera.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'Solo se pueden agregar líneas a un ingreso pendiente');
  }
  const creado = await prisma.ingresoDetalle.create({
    data: {
      cabeceraId: cabecera.id,
      medicamentoId: igd_medicamento_id,
      cantidad: igd_cantidad,
      lote: igd_lote ?? '',
      fechaVencimiento: new Date(igd_fecha_vencimiento),
    },
  });
  return mapDetalle(creado);
}

/** Elimina una línea de un ingreso que aún no fue confirmado. */
async function eliminarDetalle(detalleId) {
  const detalle = await prisma.ingresoDetalle.findUnique({ where: { id: Number(detalleId) }, include: { cabecera: true } });
  if (!detalle) {
    throw new ApiError(404, 'detalle_no_encontrado', 'La línea de detalle no existe');
  }
  if (detalle.cabecera.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'Solo se pueden eliminar líneas de un ingreso pendiente');
  }
  await prisma.ingresoDetalle.delete({ where: { id: detalle.id } });
}

function mapCabecera(c) {
  return {
    igc_id: c.id,
    igc_codigo: c.codigo,
    igc_almacen_id: c.almacenId,
    igc_tipo: c.tipo,
    igc_fecha: c.fecha.toISOString().slice(0, 10),
    igc_proveedor: c.proveedor,
    igc_observaciones: c.observaciones,
    igc_estado: c.estado,
  };
}

function mapDetalle(d) {
  return {
    igd_id: d.id,
    igd_cabecera_id: d.cabeceraId,
    igd_medicamento_id: d.medicamentoId,
    igd_cantidad: d.cantidad,
    igd_lote: d.lote,
    igd_fecha_vencimiento: d.fechaVencimiento.toISOString().slice(0, 10),
  };
}

module.exports = { listarCabeceras, listarDetalles, crear, actualizarEstado, agregarDetalle, eliminarDetalle, mapCabecera, mapDetalle };
