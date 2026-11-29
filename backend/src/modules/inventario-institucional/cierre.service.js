const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const u = require('../../utils/inventario-institucional');
const { nombresUsuarios } = require('./inventario-institucional.service');
const { exigir, exigirNombre, filtroNombre } = require('./alcance');

/**
 * Cierre mensual (inventario físico valorado). Un mes cerrado queda CONGELADO: sus detalles se
 * guardan y nunca se recalculan, para que ingresos/salidas posteriores no alteren un informe ya emitido.
 */

const num = (d) => (d === null || d === undefined ? 0 : Number(d));
const iso = u.iso;
const aFecha = (s) => new Date(`${s}T00:00:00.000Z`);
const rango = (ym) => {
  const r = u.rangoPeriodo(ym);
  if (!r) throw new ApiError(400, 'datos_invalidos', 'El periodo debe tener el formato AAAA-MM');
  return r;
};

const CAMPOS_DETALLE = [
  'saldo_anterior_cantidad', 'saldo_anterior_precio', 'saldo_anterior_importe', 'transferencia_cantidad', 'transferencia_precio',
  'transferencia_importe', 'compra_local_cantidad', 'compra_local_precio', 'compra_local_importe', 'total_ingresos_cantidad',
  'total_ingresos_precio', 'total_ingresos_importe', 'egreso_cantidad', 'egreso_importe', 'saldo_mes_cantidad', 'saldo_mes_precio',
  'saldo_mes_importe',
];
const aCamel = (k) => k.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

const mapDetalle = (d) => ({
  id: d.id, producto_id: d.productoId, partida_codigo: d.partidaCodigo, codigo: d.codigo, descripcion: d.descripcion,
  forma_farmaceutica: d.formaFarmaceutica, grupo_producto: d.grupoProducto,
  ...Object.fromEntries(CAMPOS_DETALLE.map((k) => [k, num(d[aCamel(k)])])),
});

/** Calcula el movimiento del mes de todos los productos activos (sin guardar nada). */
async function resolverAlmacen(almacenId, alcance) {
  const id = Number(almacenId);
  const a = Number.isInteger(id) && id > 0 ? await prisma.iinAlmacen.findFirst({ where: { id, activo: true } }) : null;
  if (!a) throw new ApiError(400, 'datos_invalidos', 'Selecciona el almacén del cierre');
  exigir(alcance, a.id);
  return a;
}

async function calcular(ym, almacen) {
  const { periodo, desde, hasta } = rango(ym);
  const anterior = await prisma.iinCierre.findFirst({ where: { periodo: aFecha(u.periodoAnterior(periodo)), almacen: almacen.nombre }, include: { detalles: true } });
  const saldoPrevio = new Map((anterior?.detalles ?? []).filter((d) => d.productoId).map((d) => [d.productoId, { cantidad: num(d.saldoMesCantidad), importe: num(d.saldoMesImporte) }]));

  const [productos, lotes, salidas, bajas, trfSalidas, reembolsos] = await Promise.all([
    prisma.iinProducto.findMany({ where: { activo: true }, include: { partida: { select: { codigo: true } } }, orderBy: [{ partidaId: 'asc' }, { codigo: 'asc' }, { nombre: 'asc' }] }),
    prisma.iinLote.findMany({
      where: { OR: [{ ingresoId: { not: null } }, { transferenciaId: { not: null } }], almacenId: almacen.id },
      select: { id: true, productoId: true, cantidadInicial: true, importeTotal: true, precioUnitario: true, ingreso: { select: { fechaIngreso: true, tipoIngreso: true } }, transferencia: { select: { fecha: true } } },
    }),
    prisma.iinSalidaDetalle.findMany({ where: { salida: { estado: 'ACTIVA' }, lote: { almacenId: almacen.id } }, select: { loteId: true, cantidad: true, salida: { select: { fechaSalida: true } } } }),
    prisma.iinAjuste.findMany({ where: { lote: { almacenId: almacen.id } }, select: { loteId: true, cantidad: true, fecha: true } }), // las bajas son egresos
    // Lo que SALE hacia otro almacén también es egreso (lo que entra ya viene como lote con transferenciaId).
    prisma.iinTransferenciaDetalle.findMany({ where: { transferencia: { estado: 'ACTIVA' }, loteOrigen: { almacenId: almacen.id } }, select: { loteOrigenId: true, cantidad: true, transferencia: { select: { fecha: true } } } }),
    // El reembolso se refleja como ingreso y egreso contables (transferencia), sin tocar el stock físico.
    prisma.iinReembolsoDetalle.findMany({ where: { reembolso: { almacenId: almacen.id, fecha: { lte: aFecha(hasta) } } }, include: { reembolso: { select: { fecha: true } } } }),
  ]);
  const productoDeLote = new Map();
  const lotesPorProducto = new Map();
  for (const l of lotes) {
    productoDeLote.set(l.id, l.productoId);
    if (!lotesPorProducto.has(l.productoId)) lotesPorProducto.set(l.productoId, []);
    lotesPorProducto.get(l.productoId).push({ id: l.id, fecha: iso(l.ingreso?.fechaIngreso ?? l.transferencia?.fecha), tipo: l.ingreso?.tipoIngreso ?? 'transferencia', cantidad: l.cantidadInicial, importe: num(l.importeTotal), precio: num(l.precioUnitario) });
  }
  // Lote virtual solo para el cálculo del cierre: la misma cantidad se egresa el mismo día,
  // haciendo visible la liquidación sin modificar existencias reales.
  const loteVirtualReembolso = new Map();
  for (const r of reembolsos) {
    const id = -r.id;
    loteVirtualReembolso.set(id, r);
    productoDeLote.set(id, r.productoId);
    if (!lotesPorProducto.has(r.productoId)) lotesPorProducto.set(r.productoId, []);
    lotesPorProducto.get(r.productoId).push({ id, fecha: iso(r.reembolso.fecha), tipo: 'transferencia', virtual: true, cantidad: r.cantidad,
      importe: r.cantidad * num(r.precioUnitario), precio: num(r.precioUnitario) });
  }
  const salidasPorProducto = new Map();
  for (const s of salidas) {
    const pid = productoDeLote.get(s.loteId);
    if (!pid) continue;
    if (!salidasPorProducto.has(pid)) salidasPorProducto.set(pid, []);
    salidasPorProducto.get(pid).push({ loteId: s.loteId, fecha: iso(s.salida.fechaSalida), cantidad: s.cantidad });
  }
  for (const t of trfSalidas) {
    const pid = productoDeLote.get(t.loteOrigenId);
    if (!pid) continue;
    if (!salidasPorProducto.has(pid)) salidasPorProducto.set(pid, []);
    salidasPorProducto.get(pid).push({ loteId: t.loteOrigenId, fecha: iso(t.transferencia.fecha), cantidad: t.cantidad });
  }
  for (const a of bajas) {
    const pid = productoDeLote.get(a.loteId);
    if (!pid) continue;
    if (!salidasPorProducto.has(pid)) salidasPorProducto.set(pid, []);
    salidasPorProducto.get(pid).push({ loteId: a.loteId, fecha: iso(a.fecha), cantidad: a.cantidad });
  }
  for (const [loteId, r] of loteVirtualReembolso) {
    if (!salidasPorProducto.has(r.productoId)) salidasPorProducto.set(r.productoId, []);
    salidasPorProducto.get(r.productoId).push({ loteId, fecha: iso(r.reembolso.fecha), virtual: true, cantidad: r.cantidad });
  }

  const detalles = productos.map((p) => ({
    producto_id: p.id, partida_codigo: p.partida?.codigo ?? null, codigo: p.codigo,
    descripcion: u.nombreProducto(p.nombre, p.concentracion), forma_farmaceutica: p.formaFarmaceutica, grupo_producto: p.grupoProducto,
    ...u.calcularProducto({
      lotes: lotesPorProducto.get(p.id) ?? [], salidas: salidasPorProducto.get(p.id) ?? [], desde, hasta,
      saldoPrevio: anterior ? saldoPrevio.get(p.id) : undefined,
    }),
  }));
  const totales = Object.fromEntries(u.CAMPOS_IMPORTE.map((k) => [k, u.redondear(detalles.reduce((s, d) => s + d[k], 0))]));
  return { periodo, desde, hasta, detalles, totales };
}

async function preview(q, alcance) {
  const almacen = await resolverAlmacen(q.almacen_id, alcance);
  const c = await calcular(q.periodo, almacen);
  const cerrado = await prisma.iinCierre.findFirst({ where: { periodo: aFecha(c.periodo), almacen: almacen.nombre }, select: { id: true } });
  return {
    almacen: almacen.nombre, periodo: c.periodo, fecha_desde: c.desde, fecha_hasta: c.hasta, ya_cerrado: Boolean(cerrado), cierre_id: cerrado?.id ?? null,
    total_items: c.detalles.length, totales: c.totales, resumen_grupos: u.resumenGrupos(c.detalles), detalles: c.detalles,
  };
}

async function productoPreview(productoId, q, alcance) {
  const id = Number(productoId);
  const almacen = await resolverAlmacen(q.almacen_id, alcance);
  const c = await calcular(q.periodo, almacen);
  const detalle = c.detalles.find((d) => d.producto_id === id);
  if (!detalle) throw new ApiError(404, 'no_encontrado', 'El producto no está disponible para el cierre solicitado.');
  const producto = await prisma.iinProducto.findUnique({ where: { id } });
  const lotes = await prisma.iinLote.findMany({ where: { productoId: id, almacenId: almacen.id }, include: { ingreso: true, transferencia: true, proveedor: { select: { nombre: true } } }, orderBy: { id: 'asc' } });
  const ids = lotes.map((l) => l.id);
  const egresos = await prisma.iinSalidaDetalle.findMany({
    where: { loteId: { in: ids }, salida: { estado: 'ACTIVA', fechaSalida: { gte: aFecha(c.desde), lte: aFecha(c.hasta) } } },
    include: { salida: { include: { unidad: true } }, lote: true }, orderBy: { id: 'asc' },
  });
  const trfMes = await prisma.iinTransferenciaDetalle.findMany({
    where: { loteOrigenId: { in: ids }, transferencia: { estado: 'ACTIVA', fecha: { gte: aFecha(c.desde), lte: aFecha(c.hasta) } } },
    include: { transferencia: { include: { destino: true } }, loteOrigen: true }, orderBy: { id: 'asc' },
  });
  const bajasMes = await prisma.iinAjuste.findMany({
    where: { loteId: { in: ids }, fecha: { gte: aFecha(c.desde), lte: aFecha(c.hasta) } }, include: { lote: true }, orderBy: { id: 'asc' },
  });
  const reembolsosMes = await prisma.iinReembolsoDetalle.findMany({
    where: { productoId: id, reembolso: { almacenId: almacen.id, fecha: { gte: aFecha(c.desde), lte: aFecha(c.hasta) } } },
    include: { reembolso: true }, orderBy: { id: 'asc' },
  });
  return {
    periodo: c.periodo,
    producto: { id, codigo: producto.codigo, nombre: u.nombreProducto(producto.nombre, producto.concentracion), forma_farmaceutica: producto.formaFarmaceutica, grupo_producto: producto.grupoProducto },
    calculo: detalle,
    ingresos: [
      ...lotes.filter((l) => { const f = iso(l.ingreso?.fechaIngreso ?? l.transferencia?.fecha); return f && f >= c.desde && f <= c.hasta; }).map((l) => ({
      fecha: iso(l.ingreso?.fechaIngreso ?? l.transferencia?.fecha), tipo: l.transferencia || u.TIPOS_TRANSFERENCIA.includes(l.ingreso?.tipoIngreso) ? 'Transferencia entre almacenes/regionales' : 'Compra local / otro ingreso',
      numero_nota: l.ingreso?.numeroNota ?? `Transf. N.º ${l.transferencia?.numero ?? l.transferencia?.id}`, numero_remision: l.ingreso?.numeroRemision ?? null, lote: l.codigoLote, proveedor: l.proveedor?.nombre ?? null,
      cantidad: l.cantidadInicial, precio_unitario: num(l.precioUnitario), importe: num(l.importeTotal),
      })),
      ...reembolsosMes.map((r) => ({ fecha: iso(r.reembolso.fecha), tipo: 'Ingreso por reembolso (contable)', numero_nota: r.reembolso.numero,
        numero_remision: r.referencia, lote: 'Reembolso', proveedor: r.referencia, cantidad: r.cantidad,
        precio_unitario: num(r.precioUnitario), importe: u.redondear(r.cantidad * num(r.precioUnitario)) })),
    ],
    egresos: [
      ...egresos.map((d) => ({
        fecha: iso(d.salida.fechaSalida), numero_salida: d.salida.numeroSalida, numero_pedido: d.salida.numeroPedido, destino: d.salida.unidad.nombre,
        lote: d.lote.codigoLote, cantidad: d.cantidad, precio_unitario: num(d.lote.precioUnitario), importe: u.redondear(d.cantidad * num(d.lote.precioUnitario)),
      })),
      ...trfMes.map((t) => ({
        fecha: iso(t.transferencia.fecha), numero_salida: null, numero_pedido: null, destino: `Transferencia N.º ${t.transferencia.numero ?? t.transferencia.id} hacia ${t.transferencia.destino.nombre}`,
        lote: t.loteOrigen.codigoLote, cantidad: t.cantidad, precio_unitario: num(t.loteOrigen.precioUnitario), importe: u.redondear(t.cantidad * num(t.loteOrigen.precioUnitario)),
      })),
      ...bajasMes.map((a) => ({
        fecha: iso(a.fecha), numero_salida: null, numero_pedido: null, destino: `Baja: ${a.tipo.toLowerCase()} — ${a.motivo}`,
        lote: a.lote.codigoLote, cantidad: a.cantidad, precio_unitario: num(a.lote.precioUnitario), importe: u.redondear(a.cantidad * num(a.lote.precioUnitario)),
      })),
      ...reembolsosMes.map((r) => ({ fecha: iso(r.reembolso.fecha), numero_salida: null, numero_pedido: r.referencia,
        destino: 'Egreso contable por reembolso', lote: 'Reembolso', cantidad: r.cantidad, precio_unitario: num(r.precioUnitario),
        importe: u.redondear(r.cantidad * num(r.precioUnitario)) })),
    ],
    stock_actual: { cantidad: lotes.reduce((s, l) => s + l.cantidadActual, 0), importe_estimado: u.redondear(lotes.reduce((s, l) => s + l.cantidadActual * num(l.precioUnitario), 0)) },
    nota: 'La comparación con el stock actual es informativa: puede diferir del saldo del cierre si hubo movimientos posteriores al último día del periodo.',
  };
}

async function listar(alcance) {
  const filas = await prisma.iinCierre.findMany({ where: { ...filtroNombre(alcance, null, 'almacen') }, orderBy: { periodo: 'desc' } });
  const usuarios = await nombresUsuarios(filas.map((f) => f.usuarioId));
  return filas.map((c) => ({
    id: c.id, periodo: iso(c.periodo), fecha_desde: iso(c.fechaDesde), fecha_hasta: iso(c.fechaHasta), almacen: c.almacen, estado: c.estado,
    total_items: c.totalItems, importe_saldo_mes: num(c.importeSaldoMes), cerrado_en: c.cerradoEn, usuario: usuarios.get(c.usuarioId) ?? null,
  }));
}

async function cerrar(usuarioId, b, alcance) {
  const { periodo } = rango(b.periodo);
  const almacen = await resolverAlmacen(b.almacen_id, alcance);
  if (await prisma.iinCierre.findFirst({ where: { periodo: aFecha(periodo), almacen: almacen.nombre }, select: { id: true } })) {
    throw new ApiError(409, 'periodo_cerrado', `Este mes ya fue cerrado en ${almacen.nombre} y se conserva como documento histórico.`);
  }
  const hoy = u.hoyBolivia();
  if (periodo.slice(0, 7) > hoy.slice(0, 7)) throw new ApiError(422, 'periodo_futuro', 'No se puede cerrar un mes que aún no comienza.');
  const c = await calcular(b.periodo, almacen);
  const t = c.totales;
  const cierre = await prisma.$transaction(async (tx) => {
    const cab = await tx.iinCierre.create({
      data: {
        almacen: almacen.nombre, periodo: aFecha(c.periodo), fechaDesde: aFecha(c.desde), fechaHasta: aFecha(c.hasta),
        usuarioId, estado: 'CERRADO', totalItems: c.detalles.length, importeSaldoAnterior: t.saldo_anterior_importe,
        importeIngresosTransferencia: t.transferencia_importe, importeIngresosCompraLocal: t.compra_local_importe,
        importeTotalIngresos: t.total_ingresos_importe, importeEgresos: t.egreso_importe, importeSaldoMes: t.saldo_mes_importe,
        observacion: String(b.observacion ?? '').trim().slice(0, 2000) || null, cerradoEn: new Date(),
      },
    });
    for (let i = 0; i < c.detalles.length; i += 500) {
      await tx.iinCierreDetalle.createMany({
        data: c.detalles.slice(i, i + 500).map((d) => ({
          cierreId: cab.id, productoId: d.producto_id, partidaCodigo: d.partida_codigo, codigo: d.codigo, descripcion: d.descripcion.slice(0, 500),
          formaFarmaceutica: d.forma_farmaceutica, grupoProducto: d.grupo_producto,
          ...Object.fromEntries(CAMPOS_DETALLE.map((k) => [aCamel(k), d[k]])),
        })),
      });
    }
    return cab;
  }, { timeout: 60000 });
  return { cierre_id: cierre.id, periodo: iso(cierre.periodo), total_items: cierre.totalItems, mensaje: 'Cierre mensual registrado. El resultado queda congelado para trazabilidad.' };
}

async function detalle(id, alcance) {
  const c = await prisma.iinCierre.findUnique({ where: { id: Number(id) || 0 }, include: { detalles: { orderBy: [{ codigo: 'asc' }, { descripcion: 'asc' }] } } });
  if (!c) throw new ApiError(404, 'no_encontrado', 'Cierre mensual no encontrado');
  exigirNombre(alcance, c.almacen);
  const usuarios = await nombresUsuarios([c.usuarioId]);
  const detalles = c.detalles.map(mapDetalle);
  return {
    cierre: {
      id: c.id, periodo: iso(c.periodo), fecha_desde: iso(c.fechaDesde), fecha_hasta: iso(c.fechaHasta), almacen: c.almacen, estado: c.estado,
      total_items: c.totalItems, cerrado_en: c.cerradoEn, observacion: c.observacion, usuario: usuarios.get(c.usuarioId) ?? null,
      totales: {
        saldo_anterior_importe: num(c.importeSaldoAnterior), transferencia_importe: num(c.importeIngresosTransferencia),
        compra_local_importe: num(c.importeIngresosCompraLocal), total_ingresos_importe: num(c.importeTotalIngresos),
        egreso_importe: num(c.importeEgresos), saldo_mes_importe: num(c.importeSaldoMes),
      },
    },
    detalles, resumen_grupos: u.resumenGrupos(detalles),
  };
}

module.exports = { preview, productoPreview, listar, cerrar, detalle };
