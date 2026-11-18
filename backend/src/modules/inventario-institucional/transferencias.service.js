const { sqlDeRegistro } = require('../../middleware/sql-sede');
const prisma = require('../../config/prisma-client');
const u = require('../../utils/inventario-institucional');
const { exigir, permite, filtroId } = require('./alcance');
const {
  nombresUsuarios, validarPeriodoAbierto, resolverAlmacen, fechaIso, aFecha, entero, texto, num, invalido, noEncontrado, conflicto,
} = require('./inventario-institucional.service');

/**
 * Transferencia entre almacenes: un solo movimiento «sale de A → entra a B».
 *  - Descuenta los lotes de A (atómico, nunca negativo) y crea en B un lote por línea con el mismo código, vencimiento,
 *    proveedor y precio (así el valor no cambia al mover el stock).
 *  - La recepción es inmediata (no hay estado «en tránsito»).
 *  - En el cierre mensual cuenta como egreso en A y como ingreso «Transferencia» en B; el kardex muestra ambas filas.
 *  - Se opera desde el almacén de ORIGEN: el usuario necesita acceso a él (no al destino).
 *  - Anular solo es posible si el stock llegado a B sigue intacto; si ya se usó, hay que devolverlo con otra transferencia.
 */

async function crear(usuarioId, rolCodigo, b, alcance) {
  const origen = await resolverAlmacen(b.origen_id);
  const destino = await resolverAlmacen(b.destino_id);
  if (origen.id === destino.id) throw invalido('El almacén de origen y el de destino deben ser distintos');
  exigir(alcance, origen.id);
  const fecha = fechaIso(b.fecha, 'La fecha');
  const detalle = Array.isArray(b.detalle) ? b.detalle : [];
  if (!detalle.length || detalle.length > 200) throw invalido('La transferencia debe tener entre 1 y 200 ítems');
  await validarPeriodoAbierto(fecha, rolCodigo, origen.nombre);
  await validarPeriodoAbierto(fecha, rolCodigo, destino.nombre);

  const porLote = new Map();
  detalle.forEach((d, i) => {
    const loteId = entero(d.lote_id, `Ítem ${i + 1}: lote`);
    porLote.set(loteId, (porLote.get(loteId) ?? 0) + entero(d.cantidad, `Ítem ${i + 1}: cantidad`));
  });

  return prisma.$transaction(async (tx) => {
    const trf = await tx.iinTransferencia.create({
      data: { fecha: aFecha(fecha), origenId: origen.id, destinoId: destino.id, observaciones: texto(b.observaciones, 2000), usuarioId },
    });
    await tx.iinTransferencia.update({ where: { id: trf.id }, data: { numero: trf.id } });
    for (const [loteId, cantidad] of porLote) {
      const lote = await tx.iinLote.findUnique({ where: { id: loteId } });
      if (!lote) throw invalido(`El lote ${loteId} no existe`);
      if (lote.almacenId !== origen.id) throw conflicto('lote_otro_almacen', `El lote ${lote.codigoLote} no pertenece a ${origen.nombre}.`);
      const r = await tx.iinLote.updateMany({ where: { id: loteId, almacenId: origen.id, cantidadActual: { gte: cantidad } }, data: { cantidadActual: { decrement: cantidad } } });
      if (r.count === 0) throw conflicto('stock_insuficiente', `Stock insuficiente en el lote ${lote.codigoLote}. Disponible: ${lote.cantidadActual}. Solicitado: ${cantidad}.`);
      const nuevo = await tx.iinLote.create({
        data: {
          productoId: lote.productoId, almacenId: destino.id, transferenciaId: trf.id, proveedorId: lote.proveedorId, codigoLote: lote.codigoLote,
          fechaVencimiento: lote.fechaVencimiento, cantidadInicial: cantidad, cantidadActual: cantidad, precioUnitario: lote.precioUnitario,
          importeTotal: u.redondear(cantidad * num(lote.precioUnitario)),
        },
      });
      await tx.iinTransferenciaDetalle.create({ data: { transferenciaId: trf.id, loteOrigenId: loteId, loteDestinoId: nuevo.id, cantidad } });
    }
    return { transferencia_id: trf.id, numero: trf.id, items: porLote.size };
  }, { timeout: 30000 });
}

async function listar(q, alcance) {
  const por = Math.min(Math.max(Number(q.por_pagina) || 50, 1), 200);
  const pagina = Math.max(Number(q.pagina) || 1, 1);
  const rango = {};
  if (q.desde) rango.gte = aFecha(fechaIso(q.desde, 'desde'));
  if (q.hasta) rango.lte = aFecha(fechaIso(q.hasta, 'hasta'));
  const pedido = q.almacen_id ? entero(q.almacen_id, 'almacén') : null;
  if (pedido) exigir(alcance, pedido);
  // Se ve una transferencia si el almacén pedido (o alguno permitido) es su origen o su destino.
  const ids = pedido ? [pedido] : alcance?.ids;
  const where = {
    ...(Object.keys(rango).length ? { fecha: rango } : {}),
    ...(ids ? { OR: [{ origenId: { in: ids } }, { destinoId: { in: ids } }] } : {}),
    ...(q.estado ? { estado: String(q.estado) } : {}),
  };
  const [total, filas] = await Promise.all([
    prisma.iinTransferencia.count({ where }),
    prisma.iinTransferencia.findMany({
      where, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * por, take: por,
      include: { origen: true, destino: true, detalles: { include: { loteOrigen: { select: { precioUnitario: true } } } } },
    }),
  ]);
  const usuarios = await nombresUsuarios(filas.map((f) => f.usuarioId));
  return {
    total, pagina, por_pagina: por,
    items: filas.map((f) => ({
      id: f.id, numero: f.numero, fecha: u.iso(f.fecha), origen_id: f.origenId, origen: f.origen.nombre, destino_id: f.destinoId, destino: f.destino.nombre,
      estado: f.estado, items: f.detalles.length, total: u.redondear(f.detalles.reduce((s, d) => s + d.cantidad * num(d.loteOrigen.precioUnitario), 0)),
      usuario: usuarios.get(f.usuarioId) ?? null, puede_anular: permite(alcance, f.origenId),
    })),
  };
}

async function detalle(id, alcance) {
  const f = await prisma.iinTransferencia.findUnique({
    where: { id: entero(id, 'id') },
    include: { origen: true, destino: true, detalles: { orderBy: { id: 'asc' }, include: { loteOrigen: { include: { producto: { include: { partida: true } } } } } } },
  });
  if (!f) throw noEncontrado('Transferencia no encontrada');
  if (!permite(alcance, f.origenId) && !permite(alcance, f.destinoId)) exigir(alcance, f.origenId);
  const usuarios = await nombresUsuarios([f.usuarioId]);
  const items = f.detalles.map((d) => ({
    partida: d.loteOrigen.producto.partida?.codigo ?? null, codigo: d.loteOrigen.producto.codigo,
    descripcion: u.nombreProducto(d.loteOrigen.producto.nombre, d.loteOrigen.producto.concentracion), lote: d.loteOrigen.codigoLote,
    vencimiento: u.iso(d.loteOrigen.fechaVencimiento), cantidad: d.cantidad, precio_unitario: num(d.loteOrigen.precioUnitario),
    importe: u.redondear(d.cantidad * num(d.loteOrigen.precioUnitario)),
  }));
  const total = u.redondear(items.reduce((s, i) => s + i.importe, 0));
  return {
    id: f.id, numero: f.numero, fecha: u.iso(f.fecha), origen: f.origen.nombre, destino: f.destino.nombre, observaciones: f.observaciones,
    estado: f.estado, motivo_anulacion: f.motivoAnulacion, registrado_por: usuarios.get(f.usuarioId) ?? null, total, total_literal: u.montoEnLetras(total), items,
  };
}

async function anular(usuarioId, rolCodigo, id, body, alcance) {
  const trfId = entero(id, 'id');
  const motivo = texto(body.motivo, 500);
  if (!motivo || motivo.length < 5) throw invalido('Indica el motivo de la anulación (mínimo 5 caracteres)');
  const f = await prisma.iinTransferencia.findUnique({ where: { id: trfId }, include: { origen: true, destino: true, detalles: true } });
  if (!f) throw noEncontrado('Transferencia no encontrada');
  exigir(alcance, f.origenId);
  await validarPeriodoAbierto(u.iso(f.fecha), rolCodigo, f.origen.nombre);
  await validarPeriodoAbierto(u.iso(f.fecha), rolCodigo, f.destino.nombre);

  return prisma.$transaction(async (tx) => {
    const r = await tx.iinTransferencia.updateMany({ where: { id: trfId, estado: 'ACTIVA' }, data: { estado: 'ANULADA', motivoAnulacion: motivo, anuladaEn: new Date(), anuladaPor: usuarioId } });
    if (r.count === 0) throw conflicto('ya_anulada', 'La transferencia ya estaba anulada.');
    for (const d of f.detalles) {
      if (d.loteDestinoId) {
        // El lote de destino solo se retira si NADIE lo tocó (cantidad actual = cantidad inicial).
        const borrados = await sqlDeRegistro(tx, 'iinLote', { id: d.loteDestinoId }, () => tx.$executeRaw`DELETE FROM iin_lotes WHERE lot_id = ${d.loteDestinoId} AND lot_cantidad_actual = lot_cantidad_inicial`);
        if (borrados === 0) throw conflicto('destino_ya_consumido', `El stock llegado a ${f.destino.nombre} ya se usó (salida, baja o transferencia). Devuélvelo con una nueva transferencia en sentido contrario.`);
      }
      await tx.iinLote.update({ where: { id: d.loteOrigenId }, data: { cantidadActual: { increment: d.cantidad } } });
    }
    return { transferencia_id: trfId, numero: f.numero, lotes_repuestos: f.detalles.length };
  }, { timeout: 30000 });
}

module.exports = { crear, listar, detalle, anular, filtroId };
