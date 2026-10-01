const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const stock = require('./stock.service');
const proveedores = require('./proveedores.service');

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
            costoUnitario: costoValido(item.igd_costo_unitario),
            ubicacionRack: item.igd_ubicacion_rack ?? '',
          })),
        },
      },
      include: { detalles: true },
    });
  });

  return mapCabecera(cabecera);
}

/**
 * Confirmar un ingreso es lo que hace entrar el stock: cada línea crea (o suma a) su lote
 * en el almacén y deja el renglón de kardex. Solo un ingreso pendiente puede cambiar de
 * estado: uno confirmado ya movió stock y no se anula desde aquí (se corrige con un ajuste).
 */
async function actualizarEstado(id, estado, usuarioId) {
  if (!ESTADOS_VALIDOS.includes(estado)) {
    throw new ApiError(400, 'estado_invalido', `estado debe ser uno de: ${ESTADOS_VALIDOS.join(', ')}`);
  }
  const existente = await prisma.ingresoCabecera.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'ingreso_no_encontrado', 'El ingreso no existe');
  }
  if (existente.estado !== 'pendiente') {
    throw new ApiError(409, 'estado_invalido', 'Solo un ingreso pendiente puede cambiar de estado');
  }
  if (estado === 'pendiente') return mapCabecera(existente);

  const usuario = await stock.nombreUsuario(usuarioId);
  const actualizada = await prisma.$transaction(async (tx) => {
    // Transición atómica: dos confirmaciones concurrentes no pueden sumar el stock dos veces.
    const transicion = await tx.ingresoCabecera.updateMany({
      where: { id: existente.id, estado: 'pendiente' },
      data: { estado },
    });
    if (transicion.count === 0) {
      throw new ApiError(409, 'estado_invalido', 'Solo un ingreso pendiente puede cambiar de estado');
    }

    if (estado === 'confirmado') {
      const detalles = await tx.ingresoDetalle.findMany({ where: { cabeceraId: existente.id }, orderBy: { id: 'asc' } });
      if (detalles.length === 0) {
        throw new ApiError(409, 'ingreso_vacio', 'No se puede confirmar un ingreso sin líneas de detalle');
      }
      const proveedor = await proveedores.obtenerOCrearPorNombre(tx, existente.proveedor);
      for (const d of detalles) {
        await stock.ingresarLote(tx, {
          almacenId: existente.almacenId,
          medicamentoId: d.medicamentoId,
          lote: d.lote || `SL-${d.id}`,
          cantidad: d.cantidad,
          fechaVencimiento: d.fechaVencimiento,
          costoUnitario: d.costoUnitario,
          ubicacionRack: d.ubicacionRack,
          proveedorId: proveedor ? proveedor.id : null,
          ingresoDetalleId: d.id,
          tipo: 'ingreso',
          documento: existente.codigo,
          usuario,
          observaciones: existente.tipo,
        });
      }
    }
    return tx.ingresoCabecera.findUnique({ where: { id: existente.id } });
  }, { timeout: 20000 });

  return mapCabecera(actualizada);
}

/** Agrega una línea a un ingreso que aún no fue confirmado. */
async function agregarDetalle(cabeceraId, { igd_medicamento_id, igd_cantidad, igd_lote, igd_fecha_vencimiento, igd_costo_unitario, igd_ubicacion_rack }) {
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
      costoUnitario: costoValido(igd_costo_unitario),
      ubicacionRack: igd_ubicacion_rack ?? '',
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

function costoValido(valor) {
  if (valor === undefined || valor === null || valor === '') return 0;
  const n = Number(valor);
  if (!Number.isFinite(n) || n < 0) {
    throw new ApiError(400, 'datos_invalidos', 'igd_costo_unitario debe ser un número mayor o igual a cero');
  }
  return n;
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
    igd_costo_unitario: Number(d.costoUnitario),
    igd_ubicacion_rack: d.ubicacionRack,
  };
}

module.exports = { listarCabeceras, listarDetalles, crear, actualizarEstado, agregarDetalle, eliminarDetalle, mapCabecera, mapDetalle };
