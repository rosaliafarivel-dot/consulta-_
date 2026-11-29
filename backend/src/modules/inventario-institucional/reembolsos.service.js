const prisma = require('../../config/prisma-client');
const { randomUUID } = require('crypto');
const ApiError = require('../../utils/api-error');
const u = require('../../utils/inventario-institucional');
const { exigir, filtroId } = require('./alcance');
const { fechaIso, aFecha, entero } = require('./inventario-institucional.service');

const num = (v) => Number(v || 0);
const texto = (v, max = 255) => String(v ?? '').trim().slice(0, max);
const error = (status, code, message) => new ApiError(status, code, message);

function mapDetalle(d) {
  const importe = u.redondear(d.cantidad * num(d.precioUnitario));
  return {
    id: d.id, producto_id: d.productoId, codigo: d.producto.codigo,
    producto: u.nombreProducto(d.producto.nombre, d.producto.concentracion),
    forma: d.producto.formaFarmaceutica, unidad: d.producto.unidadPresentacion,
    referencia: d.referencia, cantidad: d.cantidad, precio_unitario: num(d.precioUnitario), importe,
  };
}

function mapCabecera(r) {
  const detalles = r.detalles.map(mapDetalle);
  const total = u.redondear(detalles.reduce((s, d) => s + d.importe, 0));
  const grupos = new Map();
  for (const d of detalles) {
    const g = grupos.get(d.producto_id) || { producto_id: d.producto_id, codigo: d.codigo, producto: d.producto, cantidad: 0, importe: 0, facturas: 0 };
    g.cantidad += d.cantidad; g.importe += d.importe; g.facturas += 1; grupos.set(d.producto_id, g);
  }
  const consolidados = [...grupos.values()].map((g) => ({ ...g, cpp: g.cantidad ? u.redondear(g.importe / g.cantidad, 6) : 0 }));
  return {
    id: r.id, numero: r.numero, almacen_id: r.almacenId, almacen: r.almacen.nombre,
    fecha: u.iso(r.fecha), responsable: r.responsable, observacion: r.observacion,
    total, total_literal: u.montoEnLetras(total), detalles, consolidados,
  };
}

async function crear(usuarioId, body, alcance) {
  const almacenId = entero(body.almacen_id, 'Almacén');
  exigir(alcance, almacenId);
  const fecha = fechaIso(body.fecha, 'Fecha');
  const responsable = texto(body.responsable, 255);
  const items = Array.isArray(body.items) ? body.items : [];
  if (!responsable) throw error(400, 'datos_invalidos', 'Indica quién es responsable del reembolso.');
  if (!items.length || items.length > 1000) throw error(400, 'datos_invalidos', 'Agrega entre 1 y 1000 facturas/medicamentos.');
  const almacen = await prisma.iinAlmacen.findFirst({ where: { id: almacenId, activo: true } });
  if (!almacen) throw error(400, 'datos_invalidos', 'El almacén no existe o está inactivo.');

  const normalizados = items.map((it, i) => {
    const productoId = entero(it.producto_id, `Ítem ${i + 1}: producto`);
    const cantidad = entero(it.cantidad, `Ítem ${i + 1}: cantidad`);
    const precio = Number(it.precio_unitario);
    const referencia = texto(it.referencia, 255);
    if (!Number.isFinite(precio) || precio < 0 || precio > 100000000) throw error(400, 'datos_invalidos', `Ítem ${i + 1}: precio unitario inválido.`);
    if (!referencia) throw error(400, 'datos_invalidos', `Ítem ${i + 1}: indica paciente o número de factura.`);
    return { productoId, cantidad, precioUnitario: u.redondear(precio, 6), referencia };
  });
  const productos = await prisma.iinProducto.findMany({ where: { id: { in: [...new Set(normalizados.map((x) => x.productoId))] }, activo: true }, select: { id: true } });
  const ids = new Set(productos.map((p) => p.id));
  if (normalizados.some((x) => !ids.has(x.productoId))) throw error(400, 'producto_invalido', 'Uno o más productos no existen o están inactivos.');

  const cabecera = await prisma.$transaction(async (tx) => {
    const creada = await tx.iinReembolso.create({ data: {
      numero: `RMB-TMP-${randomUUID()}`, almacenId, fecha: aFecha(fecha), responsable,
      observacion: texto(body.observacion, 2000) || null, usuarioId,
    } });
    const numero = `RMB-${String(creada.id).padStart(7, '0')}`;
    await tx.iinReembolso.update({ where: { id: creada.id }, data: { numero } });
    await tx.iinReembolsoDetalle.createMany({ data: normalizados.map((d) => ({ ...d, reembolsoId: creada.id })) });
    return tx.iinReembolso.findUnique({ where: { id: creada.id }, include: { almacen: { select: { nombre: true } }, detalles: { include: { producto: true }, orderBy: { id: 'asc' } } } });
  });
  return mapCabecera(cabecera);
}

async function listar(q, alcance) {
  const por = Math.min(Math.max(Number(q.por_pagina) || 50, 1), 200);
  const pagina = Math.max(Number(q.pagina) || 1, 1);
  const fecha = {};
  if (q.desde) fecha.gte = aFecha(fechaIso(q.desde, 'Desde'));
  if (q.hasta) fecha.lte = aFecha(fechaIso(q.hasta, 'Hasta'));
  const buscar = texto(q.buscar, 120);
  const where = {
    ...filtroId(alcance, q.almacen_id ? entero(q.almacen_id, 'Almacén') : null),
    ...(Object.keys(fecha).length ? { fecha } : {}),
    ...(buscar ? { OR: [{ numero: { contains: buscar, mode: 'insensitive' } }, { responsable: { contains: buscar, mode: 'insensitive' } }, { observacion: { contains: buscar, mode: 'insensitive' } }, { detalles: { some: { referencia: { contains: buscar, mode: 'insensitive' } } } }] } : {}),
  };
  const [total, filas] = await Promise.all([
    prisma.iinReembolso.count({ where }),
    prisma.iinReembolso.findMany({ where, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * por, take: por,
      include: { almacen: { select: { nombre: true } }, detalles: { include: { producto: { select: { id: true, codigo: true, nombre: true, concentracion: true, formaFarmaceutica: true, unidadPresentacion: true } } } } } }),
  ]);
  return { total, pagina, por_pagina: por, items: filas.map(mapCabecera) };
}

async function detalle(id, alcance) {
  const r = await prisma.iinReembolso.findUnique({ where: { id: entero(id, 'Reembolso') }, include: { almacen: { select: { nombre: true } }, detalles: { include: { producto: true }, orderBy: { id: 'asc' } } } });
  if (!r) throw error(404, 'no_encontrado', 'El reembolso no existe.');
  exigir(alcance, r.almacenId);
  return mapCabecera(r);
}

module.exports = { crear, listar, detalle };
