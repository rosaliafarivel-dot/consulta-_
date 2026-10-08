const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const u = require('../../utils/inventario-institucional');
const { exigir, exigirNombre, filtroId } = require('./alcance');
const {
  nombresUsuarios, validarPeriodoAbierto, fechaIso, aFecha, entero, texto, num, invalido, noEncontrado, conflicto,
} = require('./inventario-institucional.service');

/**
 * Correcciones de stock con respaldo: anular una salida, dar de baja lotes (vencimiento, merma, daño,
 * diferencia de conteo) y fijar el stock mínimo. Solo ROLES_SUPERVISION (admin / encargado).
 * Las bajas cuentan como egreso en el cierre mensual, así el saldo siempre cuadra con el inventario.
 */

/** Anula una salida activa y devuelve cada cantidad a su lote. Atómico: no se puede anular dos veces. */
async function anularSalida(usuarioId, rolCodigo, id, body, alcance) {
  const salidaId = entero(id, 'id');
  const motivo = texto(body.motivo, 500);
  if (!motivo || motivo.length < 5) throw invalido('Indica el motivo de la anulación (mínimo 5 caracteres)');
  const salida = await prisma.iinSalida.findUnique({ where: { id: salidaId }, include: { detalles: true } });
  if (!salida) throw noEncontrado('Nota de salida no encontrada');
  exigir(alcance, salida.almacenId);
  await validarPeriodoAbierto(u.iso(salida.fechaSalida), rolCodigo, salida.almacenOrigen);

  return prisma.$transaction(async (tx) => {
    const r = await tx.iinSalida.updateMany({
      where: { id: salidaId, estado: 'ACTIVA' },
      data: { estado: 'ANULADA', motivoAnulacion: motivo, anuladaEn: new Date(), anuladaPor: usuarioId },
    });
    if (r.count === 0) throw conflicto('ya_anulada', 'La nota de salida ya estaba anulada.');
    for (const d of salida.detalles) {
      await tx.iinLote.update({ where: { id: d.loteId }, data: { cantidadActual: { increment: d.cantidad } } });
    }
    return { salida_id: salidaId, numero_salida: salida.numeroSalida, lotes_repuestos: salida.detalles.length };
  }, { timeout: 30000 });
}

/** Registra bajas de varios lotes en una sola transacción; el stock nunca queda negativo. */
async function crearAjuste(usuarioId, rolCodigo, b, alcance) {
  const tipo = String(b.tipo ?? '').toUpperCase();
  if (!u.TIPOS_AJUSTE.includes(tipo)) throw invalido('Tipo de baja no válido');
  const motivo = texto(b.motivo, 500);
  if (!motivo || motivo.length < 5) throw invalido('Indica el motivo (mínimo 5 caracteres)');
  const fecha = fechaIso(b.fecha, 'La fecha');
  const items = Array.isArray(b.items) ? b.items : [];
  if (!items.length || items.length > 200) throw invalido('Agrega entre 1 y 200 lotes');

  const porLote = new Map();
  items.forEach((it, i) => {
    const loteId = entero(it.lote_id, `Ítem ${i + 1}: lote`);
    porLote.set(loteId, (porLote.get(loteId) ?? 0) + entero(it.cantidad, `Ítem ${i + 1}: cantidad`));
  });

  // El mes cerrado se valida por el almacén de cada lote dado de baja.
  const almacenes = await prisma.iinLote.findMany({ where: { id: { in: [...porLote.keys()] } }, select: { almacen: { select: { nombre: true } } } });
  for (const nombre of new Set(almacenes.map((l) => l.almacen.nombre))) {
    exigirNombre(alcance, nombre);
    await validarPeriodoAbierto(fecha, rolCodigo, nombre);
  }

  return prisma.$transaction(async (tx) => {
    for (const [loteId, cantidad] of porLote) {
      const lote = await tx.iinLote.findUnique({ where: { id: loteId }, select: { codigoLote: true, cantidadActual: true } });
      if (!lote) throw invalido(`El lote ${loteId} no existe`);
      const r = await tx.iinLote.updateMany({ where: { id: loteId, cantidadActual: { gte: cantidad } }, data: { cantidadActual: { decrement: cantidad } } });
      if (r.count === 0) throw conflicto('stock_insuficiente', `Stock insuficiente en el lote ${lote.codigoLote}. Disponible: ${lote.cantidadActual}. Baja solicitada: ${cantidad}.`);
      await tx.iinAjuste.create({ data: { loteId, tipo, cantidad, motivo, fecha: aFecha(fecha), usuarioId } });
    }
    return { lotes: porLote.size, unidades: [...porLote.values()].reduce((s, n) => s + n, 0) };
  }, { timeout: 30000 });
}

async function listarAjustes(q, alcance) {
  const por = Math.min(Math.max(Number(q.por_pagina) || 50, 1), 200);
  const pagina = Math.max(Number(q.pagina) || 1, 1);
  const buscar = String(q.buscar ?? '').trim();
  const rango = {};
  if (q.desde) rango.gte = aFecha(fechaIso(q.desde, 'desde'));
  if (q.hasta) rango.lte = aFecha(fechaIso(q.hasta, 'hasta'));
  const where = {
    ...(Object.keys(rango).length ? { fecha: rango } : {}),
    ...(u.TIPOS_AJUSTE.includes(String(q.tipo)) ? { tipo: String(q.tipo) } : {}),
    ...(alcance || q.almacen_id ? { lote: filtroId(alcance, q.almacen_id ? entero(q.almacen_id, 'almacén') : null) } : {}),
    ...(buscar ? { OR: [
      { motivo: { contains: buscar, mode: 'insensitive' } }, { lote: { codigoLote: { contains: buscar, mode: 'insensitive' } } },
      { lote: { producto: { nombre: { contains: buscar, mode: 'insensitive' } } } }, { lote: { producto: { codigo: { contains: buscar, mode: 'insensitive' } } } },
    ] } : {}),
  };
  const [total, filas] = await Promise.all([
    prisma.iinAjuste.count({ where }),
    prisma.iinAjuste.findMany({ where, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * por, take: por, include: { lote: { include: { producto: true } } } }),
  ]);
  const usuarios = await nombresUsuarios(filas.map((f) => f.usuarioId));
  return {
    total, pagina, por_pagina: por,
    items: filas.map((a) => ({
      id: a.id, fecha: u.iso(a.fecha), tipo: a.tipo, codigo: a.lote.producto.codigo, producto: u.nombreProducto(a.lote.producto.nombre, a.lote.producto.concentracion),
      lote: a.lote.codigoLote, cantidad: a.cantidad, valor: u.redondear(a.cantidad * num(a.lote.precioUnitario)), motivo: a.motivo, usuario: usuarios.get(a.usuarioId) ?? null,
    })),
  };
}

/**
 * Fija el stock mínimo. Con almacen_id: mínimo ESPECÍFICO de ese almacén (stock_minimo null lo quita y vuelve a regir el general).
 * Sin almacen_id: mínimo GENERAL del producto, que rige donde no hay uno específico; solo lo cambia quien ve todos los almacenes.
 */
async function actualizarStockMinimo(id, body, alcance) {
  const productoId = entero(id, 'producto');
  if (!(await prisma.iinProducto.findFirst({ where: { id: productoId, activo: true }, select: { id: true } }))) throw noEncontrado('Producto no encontrado');
  const quitar = body.stock_minimo === null || body.stock_minimo === '';
  const minimo = quitar ? null : entero(body.stock_minimo, 'El stock mínimo', 0);
  if (minimo !== null && minimo > 10000000) throw invalido('El stock mínimo es demasiado alto');

  if (body.almacen_id) {
    const almacenId = entero(body.almacen_id, 'almacén');
    exigir(alcance, almacenId);
    if (!(await prisma.iinAlmacen.findFirst({ where: { id: almacenId, activo: true }, select: { id: true } }))) throw invalido('El almacén no existe o está inactivo');
    if (quitar) await prisma.iinStockMinimo.deleteMany({ where: { productoId, almacenId } });
    else await prisma.iinStockMinimo.upsert({ where: { productoId_almacenId: { productoId, almacenId } }, update: { minimo }, create: { productoId, almacenId, minimo } });
    return { id: productoId, almacen_id: almacenId, stock_minimo: minimo };
  }
  if (alcance) throw new ApiError(403, 'almacen_no_autorizado', 'Solo quien ve todos los almacenes puede cambiar el mínimo general; fija el mínimo de tu almacén.');
  if (quitar) throw invalido('El mínimo general no se puede quitar');
  await prisma.iinProducto.update({ where: { id: productoId }, data: { stockMinimo: minimo } });
  return { id: productoId, almacen_id: null, stock_minimo: minimo };
}

module.exports = { anularSalida, crearAjuste, listarAjustes, actualizarStockMinimo };
