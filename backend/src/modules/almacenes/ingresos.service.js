const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const stock = require('./stock.service');
const proveedores = require('./proveedores.service');
const bitacora = require('./bitacora.service');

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

  const actor = bitacora.actor();
  const cabecera = await prisma.$transaction(async (tx) => {
    const total = await tx.ingresoCabecera.count();
    const codigo = `ING-${new Date().getFullYear()}-${String(total + 1).padStart(3, '0')}`;

    const creada = await tx.ingresoCabecera.create({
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
    await bitacora.registrar(tx, {
      actor, accion: 'ingreso.crear', entidad: 'ingreso', entidadId: creada.id, documento: creada.codigo, almacenId: creada.almacenId,
      resumen: `Ingreso ${creada.codigo} creado (${igc_tipo}, ${items.length} línea(s))`,
      datos: { tipo: igc_tipo, proveedor: igc_proveedor ?? '', lineas: items.length },
    });
    return creada;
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

  const actor = bitacora.actor();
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

    let lineas = [];
    if (estado === 'confirmado') {
      const detalles = await tx.ingresoDetalle.findMany({ where: { cabeceraId: existente.id }, orderBy: { id: 'asc' } });
      if (detalles.length === 0) {
        throw new ApiError(409, 'ingreso_vacio', 'No se puede confirmar un ingreso sin líneas de detalle');
      }
      lineas = detalles.map((d) => ({ medicamentoId: d.medicamentoId, lote: d.lote || `SL-${d.id}`, cantidad: d.cantidad }));
      const proveedor = await proveedores.obtenerOCrearPorNombre(tx, existente.proveedor, { actor, usuario, documento: existente.codigo });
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
    await bitacora.registrar(tx, {
      actor, usuario, accion: estado === 'confirmado' ? 'ingreso.confirmar' : 'ingreso.anular', entidad: 'ingreso',
      entidadId: existente.id, documento: existente.codigo, almacenId: existente.almacenId,
      resumen: estado === 'confirmado'
        ? `Ingreso ${existente.codigo} confirmado: entró stock de ${lineas.length} línea(s)`
        : `Ingreso ${existente.codigo} anulado`,
      datos: { proveedor: existente.proveedor, lineas },
    });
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
  const actor = bitacora.actor();
  const creado = await prisma.$transaction(async (tx) => {
    const d = await tx.ingresoDetalle.create({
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
    await bitacora.registrar(tx, {
      actor, accion: 'ingreso.linea_agregar', entidad: 'ingreso', entidadId: cabecera.id, documento: cabecera.codigo, almacenId: cabecera.almacenId,
      resumen: `Línea agregada al ingreso ${cabecera.codigo}: ${igd_cantidad} u. del medicamento #${igd_medicamento_id}`,
      datos: { medicamentoId: igd_medicamento_id, cantidad: igd_cantidad, lote: igd_lote ?? '' },
    });
    return d;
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
  const actor = bitacora.actor();
  await prisma.$transaction(async (tx) => {
    await tx.ingresoDetalle.delete({ where: { id: detalle.id } });
    await bitacora.registrar(tx, {
      actor, accion: 'ingreso.linea_eliminar', entidad: 'ingreso', entidadId: detalle.cabeceraId, documento: detalle.cabecera.codigo, almacenId: detalle.cabecera.almacenId,
      resumen: `Línea eliminada del ingreso ${detalle.cabecera.codigo}: ${detalle.cantidad} u. del medicamento #${detalle.medicamentoId}`,
      datos: { medicamentoId: detalle.medicamentoId, cantidad: detalle.cantidad, lote: detalle.lote },
    });
  });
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
