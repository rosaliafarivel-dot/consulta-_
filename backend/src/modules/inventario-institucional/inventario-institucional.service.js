const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const u = require('../../utils/inventario-institucional');
const { exigir, filtroId } = require('./alcance');

/**
 * Inventario Institucional (portado del PHP/Laravel «inventario-cajasalud»). Diferencias deliberadas:
 *  - El stock se descuenta de forma ATÓMICA (updateMany … cantidadActual >= cantidad): dos salidas
 *    simultáneas no pueden dejar un lote en negativo (además hay un CHECK en la base).
 *  - Ingreso/salida y sus líneas van en UNA transacción; el servidor recalcula importes.
 *  - El usuario sale siempre del JWT, nunca del cuerpo de la petición.
 *  - Un mes con cierre queda congelado: no se aceptan ingresos/salidas fechados dentro de él
 *    (solo el admin puede regularizarlos).
 */

const invalido = (m, code = 'datos_invalidos') => new ApiError(400, code, m);
const noEncontrado = (m) => new ApiError(404, 'no_encontrado', m);
const conflicto = (code, m) => new ApiError(409, code, m);

const num = (d) => (d === null || d === undefined ? 0 : Number(d));
const texto = (v, max = 255) => { const s = String(v ?? '').trim(); return s ? s.slice(0, max) : null; };
const fechaIso = (v, campo) => {
  const s = String(v ?? '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) throw invalido(`${campo} no es una fecha válida (AAAA-MM-DD)`);
  return s;
};
const aFecha = (iso) => new Date(`${iso}T00:00:00.000Z`);
const entero = (v, campo, min = 1) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min) throw invalido(`${campo} debe ser un entero mayor o igual a ${min}`);
  return n;
};

async function nombresUsuarios(ids) {
  const lista = [...new Set(ids.filter(Boolean))];
  if (!lista.length) return new Map();
  const us = await prisma.usuario.findMany({ where: { id: { in: lista } }, select: { id: true, nombre: true, apellido: true } });
  return new Map(us.map((x) => [x.id, `${x.nombre} ${x.apellido}`.trim()]));
}

/** Rechaza fechas dentro de un mes ya cerrado (salvo admin). */
async function validarPeriodoAbierto(fecha, rolCodigo, almacenNombre) {
  if (rolCodigo === u.ROL_ADMIN) return;
  const cerrado = await prisma.iinCierre.findFirst({
    where: { fechaHasta: { gte: aFecha(fecha) }, fechaDesde: { lte: aFecha(fecha) }, ...(almacenNombre ? { almacen: almacenNombre } : {}) },
    select: { id: true, periodo: true, almacen: true },
  });
  if (cerrado) {
    throw conflicto('periodo_cerrado', `El mes ${u.iso(cerrado.periodo).slice(0, 7)} ya tiene cierre mensual en ${cerrado.almacen}: no se pueden registrar movimientos con esa fecha.`);
  }
}

/** Almacén activo por id; `cliente` puede ser prisma o un tx. */
async function resolverAlmacen(valor, cliente = prisma) {
  const id = entero(valor, 'El almacén');
  const a = await cliente.iinAlmacen.findFirst({ where: { id, activo: true } });
  if (!a) throw invalido('El almacén no existe o está inactivo');
  return a;
}

// ── Catálogos ───────────────────────────────────────────────────────────────
const mapProducto = (p) => ({
  id: p.id, codigo: p.codigo, nombre: p.nombre, concentracion: p.concentracion, forma_farmaceutica: p.formaFarmaceutica,
  unidad_presentacion: p.unidadPresentacion, grupo_producto: p.grupoProducto, stock_minimo: p.stockMinimo,
  partida: p.partida ? { codigo: p.partida.codigo, nombre: p.partida.nombre } : null,
});

async function catalogos(alcance) {
  const [partidas, unidades, almacenes] = await Promise.all([
    prisma.iinPartida.findMany({ where: { activo: true }, orderBy: { codigo: 'asc' } }),
    prisma.iinUnidad.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
    prisma.iinAlmacen.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
  ]);
  const propios = alcance ? almacenes.filter((a) => alcance.ids.includes(a.id)) : almacenes;
  const porDefecto = propios.find((a) => a.nombre === u.ALMACEN_DEFECTO) ?? propios[0];
  return {
    // `almacenes`: los que el usuario opera; `almacenes_destino`: todos (una transferencia puede enviar a otra regional).
    almacenes: propios.map((a) => ({ id: a.id, nombre: a.nombre })),
    almacenes_destino: almacenes.map((a) => ({ id: a.id, nombre: a.nombre })),
    almacen_defecto_id: porDefecto?.id ?? null,
    partidas: partidas.map((p) => ({ codigo: p.codigo, nombre: p.nombre })),
    unidades: unidades.map((x) => ({ id: x.id, nombre: x.nombre, sigla: x.sigla, tipo: x.tipo })),
    grupos: u.GRUPOS,
    tipos_ingreso: u.TIPOS_INGRESO,
    regionales: u.REGIONALES,
    almacen_defecto: u.ALMACEN_DEFECTO,
    autorizado_por: u.AUTORIZADO_POR_DEFECTO,
  };
}

function filtroBusquedaProducto(buscar) {
  const q = String(buscar ?? '').trim();
  if (!q) return {};
  // Valores del selector llegan como «CÓDIGO - NOMBRE»: se busca por ambas mitades.
  const terminos = new Set([q]);
  if (q.includes(' - ')) { const [c, ...r] = q.split(' - '); terminos.add(c.trim()); terminos.add(r.join(' - ').trim()); }
  const campos = (t) => ['codigo', 'nombre', 'concentracion', 'grupoProducto'].map((k) => ({ [k]: { contains: t, mode: 'insensitive' } }));
  return { OR: [...terminos].filter(Boolean).flatMap(campos) };
}

async function buscarProductos(buscar) {
  const filas = await prisma.iinProducto.findMany({
    where: { activo: true, ...filtroBusquedaProducto(buscar) }, include: { partida: true }, orderBy: { nombre: 'asc' }, take: 20,
  });
  return filas.map(mapProducto);
}

async function lotesDeProducto(productoId, almacenId, alcance) {
  const lotes = await prisma.iinLote.findMany({
    where: { productoId: entero(productoId, 'producto'), cantidadActual: { gt: 0 }, ...filtroId(alcance, almacenId ? entero(almacenId, 'almacén') : null) },
    include: { almacen: { select: { nombre: true } } },
    orderBy: [{ fechaVencimiento: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
  });
  return lotes.map((l) => ({ id: l.id, almacen: l.almacen.nombre, codigo_lote: l.codigoLote, fecha_vencimiento: u.iso(l.fechaVencimiento), cantidad_actual: l.cantidadActual, precio_unitario: num(l.precioUnitario) }));
}

async function buscarProveedores(buscar) {
  const terminos = String(buscar ?? '').trim().split(/\s+/).filter(Boolean);
  const filas = await prisma.iinProveedor.findMany({
    where: { activo: true, AND: terminos.map((t) => ({ nombre: { contains: t, mode: 'insensitive' } })) },
    orderBy: { nombre: 'asc' }, take: 300,
  });
  return filas.map((p) => ({ id: p.id, nombre: p.nombre, telefono: p.telefono }));
}

async function crearProveedor(d) {
  const nombre = texto(d.nombre);
  if (!nombre) throw invalido('El nombre del proveedor es obligatorio');
  const dup = await prisma.iinProveedor.findFirst({ where: { nombre: { equals: nombre, mode: 'insensitive' } } });
  if (dup) throw conflicto('proveedor_duplicado', 'El proveedor ya existe en el sistema.');
  const p = await prisma.iinProveedor.create({ data: { nombre, telefono: texto(d.telefono, 30), nit: texto(d.nit, 100) } });
  return { id: p.id, nombre: p.nombre, telefono: p.telefono };
}

// ── Inventario (existencias por producto con sus lotes) ─────────────────────
async function inventario(q, alcance) {
  const hoy = u.hoyBolivia();
  const almacenFiltrado = q.almacen_id ? entero(q.almacen_id, 'almacén') : null;
  const delAlmacen = filtroId(alcance, almacenFiltrado);
  const partida = String(q.partida ?? '').trim();
  const grupo = String(q.grupo ?? '').trim();
  const where = {
    activo: true, ...filtroBusquedaProducto(q.buscar),
    ...(partida ? { partida: { codigo: partida } } : {}), ...(grupo ? { grupoProducto: grupo } : {}),
  };
  const [productos, lotes, minimos] = await Promise.all([
    prisma.iinProducto.findMany({ where, include: { partida: true }, orderBy: { nombre: 'asc' } }),
    prisma.iinLote.findMany({
      where: { cantidadActual: { gt: 0 }, ...delAlmacen },
      include: { proveedor: { select: { nombre: true } }, ingreso: { select: { fechaIngreso: true } }, transferencia: { select: { fecha: true } }, almacen: { select: { nombre: true } } },
      orderBy: [{ fechaVencimiento: { sort: 'asc', nulls: 'last' } }, { id: 'asc' }],
    }),
    prisma.iinStockMinimo.findMany({ where: { ...delAlmacen }, include: { almacen: { select: { nombre: true } } } }),
  ]);
  const minimosPorProducto = new Map();
  for (const m of minimos) { if (!minimosPorProducto.has(m.productoId)) minimosPorProducto.set(m.productoId, []); minimosPorProducto.get(m.productoId).push(m); }
  const porProducto = new Map();
  for (const l of lotes) { if (!porProducto.has(l.productoId)) porProducto.set(l.productoId, []); porProducto.get(l.productoId).push(l); }

  let filas = productos.map((p) => {
    const ls = porProducto.get(p.id) ?? [];
    const stock = ls.reduce((s, l) => s + l.cantidadActual, 0);
    const valor = ls.reduce((s, l) => s + l.cantidadActual * num(l.precioUnitario), 0);
    const proximo = u.iso(ls[0]?.fechaVencimiento);
    const especificos = minimosPorProducto.get(p.id) ?? [];
    const stockPorAlmacen = new Map();
    for (const l of ls) stockPorAlmacen.set(l.almacenId, (stockPorAlmacen.get(l.almacenId) ?? 0) + l.cantidadActual);
    const ev = u.evaluarStock({ total: stock, stockPorAlmacen, minimoGeneral: p.stockMinimo, almacenFiltrado,
      especificos: especificos.map((m) => ({ almacenId: m.almacenId, minimo: m.minimo })) });
    return {
      ...mapProducto(p), stock_minimo: ev.minimo, minimo_especifico: ev.especifico, stock_total: stock, valor_total: u.redondear(valor), proximo_vencimiento: proximo,
      minimos_almacen: especificos.map((m) => ({ almacen_id: m.almacenId, almacen: m.almacen.nombre, minimo: m.minimo, stock: stockPorAlmacen.get(m.almacenId) ?? 0 })),
      estado_stock: ev.estado, estado_vencimiento: u.estadoVencimiento(proximo, hoy),
      lotes: ls.map((l) => ({
        id: l.id, codigo_lote: l.codigoLote, fecha_ingreso: u.iso(l.ingreso?.fechaIngreso ?? l.transferencia?.fecha), fecha_vencimiento: u.iso(l.fechaVencimiento),
        cantidad_actual: l.cantidadActual, precio_unitario: num(l.precioUnitario), valor_actual: u.redondear(l.cantidadActual * num(l.precioUnitario)),
        proveedor: l.proveedor?.nombre ?? null, almacen: l.almacen.nombre,
      })),
    };
  });
  if (q.estado_stock) filas = filas.filter((f) => f.estado_stock === q.estado_stock);
  if (q.vencimiento) filas = filas.filter((f) => f.estado_vencimiento === q.vencimiento);
  if (q.solo_con_stock === '1') filas = filas.filter((f) => f.stock_total > 0);

  const resumen = {
    productos: filas.length, con_stock: filas.filter((f) => f.stock_total > 0).length,
    sin_stock: filas.filter((f) => f.estado_stock === 'SIN_STOCK').length, stock_bajo: filas.filter((f) => f.estado_stock === 'STOCK_BAJO').length,
    vencidos: filas.filter((f) => f.estado_vencimiento === 'VENCIDO').length, por_vencer: filas.filter((f) => f.estado_vencimiento === 'PROXIMO').length,
    valor_total: u.redondear(filas.reduce((s, f) => s + f.valor_total, 0)),
  };
  if (q.todos === '1') return { resumen, total: filas.length, pagina: 1, por_pagina: filas.length, items: filas };
  const por = Math.min(Math.max(Number(q.por_pagina) || 50, 1), 200);
  const pagina = Math.max(Number(q.pagina) || 1, 1);
  return { resumen, total: filas.length, pagina, por_pagina: por, items: filas.slice((pagina - 1) * por, pagina * por) };
}

// ── Ingresos ────────────────────────────────────────────────────────────────
async function siguienteNumeroIngreso() {
  const max = await prisma.iinIngreso.aggregate({ _max: { id: true } });
  return { numero_nota: `N.º ${(max._max.id ?? 0) + 1}` };
}

async function crearIngreso(usuarioId, rolCodigo, b, alcance) {
  const ing = b.ingreso || {};
  const items = Array.isArray(b.items) ? b.items : [];
  const almacenSel = await resolverAlmacen(ing.almacen_id);
  exigir(alcance, almacenSel.id);
  const almacen = almacenSel.nombre;
  const recibidoPor = texto(ing.recibido_por);
  if (!recibidoPor) throw invalido('«Recibido por» es obligatorio');
  const fecha = fechaIso(ing.fecha_ingreso, 'La fecha de ingreso');
  const tipo = ing.tipo_ingreso || 'compra_local';
  if (!u.TIPOS_INGRESO.includes(tipo)) throw invalido('Tipo de ingreso no válido');
  if (!items.length || items.length > 100) throw invalido('El ingreso debe tener entre 1 y 100 ítems');
  const nombreProveedor = texto(b.proveedor?.nombre);
  if (!nombreProveedor && !b.proveedor?.id) throw invalido('El proveedor es obligatorio');
  await validarPeriodoAbierto(fecha, rolCodigo, almacen);

  const lineas = items.map((it, i) => {
    const n = i + 1;
    const codigoLote = texto(it.lote?.codigo_lote, 100);
    if (!codigoLote) throw invalido(`Ítem ${n}: el código de lote es obligatorio`);
    const precio = Number(it.precio_unitario);
    if (!Number.isFinite(precio) || precio < 0) throw invalido(`Ítem ${n}: el precio unitario no es válido`);
    const venc = it.lote?.fecha_vencimiento ? fechaIso(it.lote.fecha_vencimiento, `Ítem ${n}: la fecha de vencimiento`) : null;
    return { productoId: entero(it.producto_id, `Ítem ${n}: producto`), codigoLote, venc, cantidad: entero(it.cantidad, `Ítem ${n}: cantidad`), precio: u.redondear(precio, 6) };
  });

  return prisma.$transaction(async (tx) => {
    let proveedor = b.proveedor?.id ? await tx.iinProveedor.findUnique({ where: { id: Number(b.proveedor.id) } }) : null;
    if (!proveedor) {
      proveedor = await tx.iinProveedor.findFirst({ where: { nombre: { equals: nombreProveedor, mode: 'insensitive' } } })
        ?? await tx.iinProveedor.create({ data: { nombre: nombreProveedor, telefono: texto(b.proveedor?.telefono, 30) } });
    }
    const ids = [...new Set(lineas.map((l) => l.productoId))];
    const existentes = await tx.iinProducto.count({ where: { id: { in: ids }, activo: true } });
    if (existentes !== ids.length) throw invalido('Hay productos inexistentes o inactivos en el ingreso');

    const ingreso = await tx.iinIngreso.create({
      data: {
        proveedorId: proveedor.id, usuarioId, almacen, almacenId: almacenSel.id, fechaIngreso: aFecha(fecha), tipoIngreso: tipo, recibidoPor,
        numeroRemision: texto(ing.numero_remision, 100), numeroFactura: texto(ing.numero_factura, 100),
        numeroOrdenCompra: texto(ing.numero_orden_compra, 100), observacion: texto(ing.observacion, 2000),
      },
    });
    const conNota = await tx.iinIngreso.update({ where: { id: ingreso.id }, data: { numeroNota: `N.º ${ingreso.id}` } });
    await tx.iinLote.createMany({
      data: lineas.map((l) => ({
        ingresoId: ingreso.id, almacenId: almacenSel.id, productoId: l.productoId, proveedorId: proveedor.id, codigoLote: l.codigoLote,
        fechaVencimiento: l.venc ? aFecha(l.venc) : null, cantidadInicial: l.cantidad, cantidadActual: l.cantidad,
        precioUnitario: l.precio, importeTotal: u.redondear(l.cantidad * l.precio),
      })),
    });
    return { ingreso_id: conNota.id, numero_nota: conNota.numeroNota, items: lineas.length };
  });
}

const sumaLotes = (lotes) => u.redondear(lotes.reduce((s, l) => s + num(l.importeTotal), 0));

async function listarIngresos(q, alcance) {
  const por = Math.min(Math.max(Number(q.por_pagina) || 50, 1), 200);
  const pagina = Math.max(Number(q.pagina) || 1, 1);
  const buscar = String(q.buscar ?? '').trim();
  const where = {
    ...filtroId(alcance, q.almacen_id ? entero(q.almacen_id, 'almacén') : null),
    ...(q.desde ? { fechaIngreso: { gte: aFecha(fechaIso(q.desde, 'desde')) } } : {}),
    ...(q.hasta ? { fechaIngreso: { ...(q.desde ? { gte: aFecha(fechaIso(q.desde, 'desde')) } : {}), lte: aFecha(fechaIso(q.hasta, 'hasta')) } } : {}),
    ...(buscar ? { OR: [
      { numeroNota: { contains: buscar, mode: 'insensitive' } }, { numeroRemision: { contains: buscar, mode: 'insensitive' } },
      { numeroFactura: { contains: buscar, mode: 'insensitive' } }, { proveedor: { nombre: { contains: buscar, mode: 'insensitive' } } },
    ] } : {}),
  };
  const [total, filas] = await Promise.all([
    prisma.iinIngreso.count({ where }),
    prisma.iinIngreso.findMany({
      where, orderBy: [{ fechaIngreso: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * por, take: por,
      include: { proveedor: { select: { nombre: true } }, lotes: { select: { importeTotal: true } } },
    }),
  ]);
  const usuarios = await nombresUsuarios(filas.map((f) => f.usuarioId));
  return {
    total, pagina, por_pagina: por,
    items: filas.map((f) => ({
      id: f.id, numero_nota: f.numeroNota, fecha: u.iso(f.fechaIngreso), proveedor: f.proveedor.nombre, tipo_ingreso: f.tipoIngreso,
      numero_remision: f.numeroRemision, numero_factura: f.numeroFactura, almacen: f.almacen, items: f.lotes.length,
      total: sumaLotes(f.lotes), usuario: usuarios.get(f.usuarioId) ?? null,
    })),
  };
}

async function detalleIngreso(id, alcance) {
  const f = await prisma.iinIngreso.findUnique({
    where: { id: entero(id, 'id') },
    include: { proveedor: true, lotes: { orderBy: { id: 'asc' }, include: { producto: { include: { partida: true } } } } },
  });
  if (!f) throw noEncontrado('Nota de ingreso no encontrada');
  exigir(alcance, f.almacenId);
  const usuarios = await nombresUsuarios([f.usuarioId]);
  const total = sumaLotes(f.lotes);
  return {
    id: f.id, numero_nota: f.numeroNota, fecha: u.iso(f.fechaIngreso), almacen: f.almacen, proveedor: f.proveedor.nombre,
    tipo_ingreso: f.tipoIngreso, numero_remision: f.numeroRemision, numero_factura: f.numeroFactura,
    numero_orden_compra: f.numeroOrdenCompra, observacion: f.observacion, recibido_por: f.recibidoPor,
    autorizado_por: f.autorizadoPor, registrado_por: usuarios.get(f.usuarioId) ?? null, total, total_literal: u.montoEnLetras(total),
    items: f.lotes.map((l) => ({
      partida: l.producto.partida?.codigo ?? null, codigo: l.producto.codigo, descripcion: u.nombreProducto(l.producto.nombre, l.producto.concentracion),
      forma: l.producto.formaFarmaceutica, unidad: l.producto.unidadPresentacion, lote: l.codigoLote, vencimiento: u.iso(l.fechaVencimiento),
      cantidad: l.cantidadInicial, precio_unitario: num(l.precioUnitario), importe: num(l.importeTotal),
    })),
  };
}

// ── Salidas ─────────────────────────────────────────────────────────────────
async function siguienteNumeroSalida() {
  const max = await prisma.iinSalida.aggregate({ _max: { numeroSalida: true } });
  return { numero_salida: (max._max.numeroSalida ?? 0) + 1 };
}

async function crearSalida(usuarioId, rolCodigo, b, alcance) {
  const almacenSel = await resolverAlmacen(b.almacen_id);
  exigir(alcance, almacenSel.id);
  const almacen = almacenSel.nombre;
  const solicitadoPor = texto(b.solicitado_por);
  if (!solicitadoPor) throw invalido('«Solicitado por» es obligatorio');
  const fecha = fechaIso(b.fecha_salida, 'La fecha de salida');
  const unidadId = entero(b.unidad_id, 'La unidad solicitante');
  const detalle = Array.isArray(b.detalle) ? b.detalle : [];
  if (!detalle.length) throw invalido('La salida debe tener al menos un ítem');
  await validarPeriodoAbierto(fecha, rolCodigo, almacen);

  // Un mismo lote repetido en varias líneas se suma: la validación de stock es sobre el total pedido.
  const porLote = new Map();
  detalle.forEach((d, i) => {
    const loteId = entero(d.lote_id, `Ítem ${i + 1}: lote`);
    porLote.set(loteId, (porLote.get(loteId) ?? 0) + entero(d.cantidad, `Ítem ${i + 1}: cantidad`));
  });

  return prisma.$transaction(async (tx) => {
    if (!(await tx.iinUnidad.findFirst({ where: { id: unidadId, activo: true }, select: { id: true } }))) throw invalido('La unidad solicitante no existe o está inactiva');
    const salida = await tx.iinSalida.create({
      data: {
        fechaSalida: aFecha(fecha), almacenOrigen: almacen, almacenId: almacenSel.id, numeroPedido: texto(b.numero_pedido, 100), unidadId, solicitadoPor,
        entregadoA: texto(b.entregado_a), observaciones: texto(b.observaciones, 2000), usuarioId,
      },
    });
    const conNumero = await tx.iinSalida.update({ where: { id: salida.id }, data: { numeroSalida: salida.id } });
    for (const [loteId, cantidad] of porLote) {
      const lote = await tx.iinLote.findUnique({ where: { id: loteId }, select: { codigoLote: true, cantidadActual: true, almacenId: true } });
      if (!lote) throw invalido(`El lote ${loteId} no existe`);
      if (lote.almacenId !== almacenSel.id) throw conflicto('lote_otro_almacen', `El lote ${lote.codigoLote} pertenece a otro almacén: una salida solo puede tomar lotes de ${almacen}.`);
      const r = await tx.iinLote.updateMany({ where: { id: loteId, almacenId: almacenSel.id, cantidadActual: { gte: cantidad } }, data: { cantidadActual: { decrement: cantidad } } });
      if (r.count === 0) {
        throw conflicto('stock_insuficiente', `Stock insuficiente para el lote ${lote.codigoLote}. Disponible: ${lote.cantidadActual}. Solicitado: ${cantidad}.`);
      }
      await tx.iinSalidaDetalle.create({ data: { salidaId: salida.id, loteId, cantidad } });
    }
    return { salida_id: conNumero.id, numero_salida: conNumero.numeroSalida, items: porLote.size };
  }, { timeout: 30000 });
}

async function listarSalidas(q, alcance) {
  const por = Math.min(Math.max(Number(q.por_pagina) || 50, 1), 200);
  const pagina = Math.max(Number(q.pagina) || 1, 1);
  const buscar = String(q.buscar ?? '').trim();
  const rango = {};
  if (q.desde) rango.gte = aFecha(fechaIso(q.desde, 'desde'));
  if (q.hasta) rango.lte = aFecha(fechaIso(q.hasta, 'hasta'));
  const where = {
    ...filtroId(alcance, q.almacen_id ? entero(q.almacen_id, 'almacén') : null),
    ...(Object.keys(rango).length ? { fechaSalida: rango } : {}),
    ...(q.estado ? { estado: q.estado } : {}),
    ...(buscar ? { OR: [
      { numeroPedido: { contains: buscar, mode: 'insensitive' } }, { solicitadoPor: { contains: buscar, mode: 'insensitive' } },
      { unidad: { nombre: { contains: buscar, mode: 'insensitive' } } },
      ...(/^\d+$/.test(buscar) ? [{ numeroSalida: Number(buscar) }] : []),
    ] } : {}),
  };
  const [total, filas] = await Promise.all([
    prisma.iinSalida.count({ where }),
    prisma.iinSalida.findMany({
      where, orderBy: [{ fechaSalida: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * por, take: por,
      include: { unidad: { select: { nombre: true } }, detalles: { include: { lote: { select: { precioUnitario: true } } } } },
    }),
  ]);
  const usuarios = await nombresUsuarios(filas.map((f) => f.usuarioId));
  return {
    total, pagina, por_pagina: por,
    items: filas.map((f) => ({
      id: f.id, numero_salida: f.numeroSalida, fecha: u.iso(f.fechaSalida), destino: f.unidad.nombre, numero_pedido: f.numeroPedido,
      solicitado_por: f.solicitadoPor, estado: f.estado, items: f.detalles.length,
      total: u.redondear(f.detalles.reduce((s, d) => s + d.cantidad * num(d.lote.precioUnitario), 0)), usuario: usuarios.get(f.usuarioId) ?? null,
    })),
  };
}

async function detalleSalida(id, alcance) {
  const f = await prisma.iinSalida.findUnique({
    where: { id: entero(id, 'id') },
    include: { unidad: true, detalles: { orderBy: { id: 'asc' }, include: { lote: { include: { producto: { include: { partida: true } } } } } } },
  });
  if (!f) throw noEncontrado('Nota de salida no encontrada');
  exigir(alcance, f.almacenId);
  const usuarios = await nombresUsuarios([f.usuarioId]);
  const items = f.detalles.map((d) => ({
    partida: d.lote.producto.partida?.codigo ?? null, codigo: d.lote.producto.codigo,
    descripcion: u.nombreProducto(d.lote.producto.nombre, d.lote.producto.concentracion), lote: d.lote.codigoLote,
    vencimiento: u.iso(d.lote.fechaVencimiento), cantidad: d.cantidad, precio_unitario: num(d.lote.precioUnitario),
    importe: u.redondear(d.cantidad * num(d.lote.precioUnitario)),
  }));
  const total = u.redondear(items.reduce((s, i) => s + i.importe, 0));
  return {
    id: f.id, numero_salida: f.numeroSalida, fecha: u.iso(f.fechaSalida), almacen: f.almacenOrigen, destino: f.unidad.nombre,
    numero_pedido: f.numeroPedido, solicitado_por: f.solicitadoPor, entregado_a: f.entregadoA, observaciones: f.observaciones,
    estado: f.estado, motivo_anulacion: f.motivoAnulacion, registrado_por: usuarios.get(f.usuarioId) ?? null, total, total_literal: u.montoEnLetras(total), items,
  };
}

// ── Kardex ──────────────────────────────────────────────────────────────────
async function kardex(q, alcance) {
  const buscar = String(q.buscar ?? '').trim();
  const procedencia = String(q.procedencia ?? '').trim();
  const tipo = String(q.tipo ?? '').toUpperCase();
  const esFiltroReembolso = ['REEMBOLSO', 'REEMBOLSO_INGRESO', 'EGRESO_REEMBOLSO'].includes(tipo);
  const desde = q.fecha_desde ? aFecha(fechaIso(q.fecha_desde, 'fecha_desde')) : null;
  const hasta = q.fecha_hasta ? aFecha(fechaIso(q.fecha_hasta, 'fecha_hasta')) : null;
  const hayFiltros = Boolean(buscar || procedencia || tipo || desde || hasta || q.almacen_id);
  const limite = hayFiltros ? 300 : 10;
  const almacenId = q.almacen_id ? entero(q.almacen_id, 'almacén') : null;
  const prod = buscar ? { producto: filtroBusquedaProducto(buscar) } : {};
  const delAlmacen = filtroId(alcance, almacenId);
  const hayAlmacen = Object.keys(delAlmacen).length > 0;
  const rango = (campo) => (desde || hasta ? { [campo]: { ...(desde ? { gte: desde } : {}), ...(hasta ? { lte: hasta } : {}) } } : {});

  const [ings, sals, bajas, trfEnt, trfSal, rmbs] = await Promise.all([
    (tipo === 'SALIDA' || tipo === 'BAJA' || tipo === 'TRANSFERENCIA' || esFiltroReembolso) ? [] : prisma.iinLote.findMany({
      where: { ingresoId: { not: null }, ...prod, ...delAlmacen,
        ingreso: { ...rango('fechaIngreso'), ...(procedencia ? { proveedor: { nombre: { contains: procedencia, mode: 'insensitive' } } } : {}) } },
      include: { producto: { include: { partida: true } }, proveedor: true, ingreso: true, almacen: { select: { nombre: true } } },
      orderBy: [{ ingreso: { fechaIngreso: 'desc' } }, { id: 'desc' }], take: limite,
    }),
    (tipo === 'INGRESO' || tipo === 'BAJA' || tipo === 'TRANSFERENCIA' || esFiltroReembolso) ? [] : prisma.iinSalidaDetalle.findMany({
      where: { salida: { estado: 'ACTIVA', ...rango('fechaSalida'), ...(procedencia ? { unidad: { nombre: { contains: procedencia, mode: 'insensitive' } } } : {}) },
        ...(buscar || hayAlmacen ? { lote: { ...prod, ...delAlmacen } } : {}) },
      include: { salida: { include: { unidad: true } }, lote: { include: { producto: { include: { partida: true } }, almacen: { select: { nombre: true } } } } },
      orderBy: [{ salida: { fechaSalida: 'desc' } }, { id: 'desc' }], take: limite,
    }),
    // Las bajas/ajustes también mueven stock: sin ellas el kardex no cuadra con el inventario.
    (tipo === 'INGRESO' || tipo === 'SALIDA' || tipo === 'TRANSFERENCIA' || esFiltroReembolso || procedencia) ? [] : prisma.iinAjuste.findMany({
      where: { ...rango('fecha'), ...(buscar || hayAlmacen ? { lote: { ...prod, ...delAlmacen } } : {}) },
      include: { lote: { include: { producto: { include: { partida: true } }, almacen: { select: { nombre: true } } } } },
      orderBy: [{ fecha: 'desc' }, { id: 'desc' }], take: limite,
    }),
    // Transferencias entre almacenes: una fila de entrada (en el destino) y una de salida (en el origen).
    (tipo === 'INGRESO' || tipo === 'SALIDA' || tipo === 'BAJA' || esFiltroReembolso) ? [] : prisma.iinLote.findMany({
      where: { transferenciaId: { not: null }, ...prod, ...delAlmacen,
        transferencia: { estado: 'ACTIVA', ...rango('fecha'), ...(procedencia ? { origen: { nombre: { contains: procedencia, mode: 'insensitive' } } } : {}) } },
      include: { producto: { include: { partida: true } }, almacen: { select: { nombre: true } }, transferencia: { include: { origen: true } } },
      orderBy: [{ transferencia: { fecha: 'desc' } }, { id: 'desc' }], take: limite,
    }),
    (tipo === 'INGRESO' || tipo === 'SALIDA' || tipo === 'BAJA' || esFiltroReembolso) ? [] : prisma.iinTransferenciaDetalle.findMany({
      where: { transferencia: { estado: 'ACTIVA', ...rango('fecha'), ...(procedencia ? { destino: { nombre: { contains: procedencia, mode: 'insensitive' } } } : {}) },
        ...(buscar || hayAlmacen ? { loteOrigen: { ...prod, ...delAlmacen } } : {}) },
      include: { transferencia: { include: { destino: true } }, loteOrigen: { include: { producto: { include: { partida: true } }, almacen: { select: { nombre: true } } } } },
      orderBy: [{ transferencia: { fecha: 'desc' } }, { id: 'desc' }], take: limite,
    }),
    (tipo === 'BAJA' || tipo === 'TRANSFERENCIA') ? [] : prisma.iinReembolsoDetalle.findMany({
      where: { reembolso: { ...rango('fecha'), ...delAlmacen }, ...prod,
        ...(procedencia ? { referencia: { contains: procedencia, mode: 'insensitive' } } : {}) },
      include: { producto: { include: { partida: true } }, reembolso: { include: { almacen: { select: { nombre: true } } } } },
      orderBy: [{ reembolso: { fecha: 'desc' } }, { id: 'desc' }], take: limite,
    }),
  ]);
  const usuarios = await nombresUsuarios([...ings.map((l) => l.ingreso?.usuarioId), ...sals.map((d) => d.salida.usuarioId), ...bajas.map((a) => a.usuarioId),
    ...trfEnt.map((l) => l.transferencia.usuarioId), ...trfSal.map((d) => d.transferencia.usuarioId), ...rmbs.map((d) => d.reembolso.usuarioId)]);

  const filas = [
    ...ings.map((l) => ({
      id: `I-${l.id}`, tipo: 'INGRESO', fecha: u.iso(l.ingreso?.fechaIngreso), registrado_en: l.ingreso?.creadoEn ?? null,
      usuario: usuarios.get(l.ingreso?.usuarioId) ?? null, referencia: l.ingreso?.numeroNota ?? '—', documento: l.ingreso?.numeroRemision ?? null,
      partida: l.producto.partida?.codigo ?? null, codigo: l.producto.codigo, producto: l.producto.nombre, forma: l.producto.formaFarmaceutica,
      almacen: l.almacen.nombre, procedencia: l.proveedor?.nombre ?? null, lote: l.codigoLote, vencimiento: u.iso(l.fechaVencimiento), cantidad: l.cantidadInicial,
      precio_unitario: num(l.precioUnitario), total: num(l.importeTotal),
    })),
    ...sals.map((d) => ({
      id: `S-${d.id}`, tipo: 'SALIDA', fecha: u.iso(d.salida.fechaSalida), registrado_en: d.salida.creadoEn,
      usuario: usuarios.get(d.salida.usuarioId) ?? null, referencia: d.salida.numeroSalida ? `N.º ${d.salida.numeroSalida}` : '—',
      documento: d.salida.numeroPedido, partida: d.lote.producto.partida?.codigo ?? null, codigo: d.lote.producto.codigo,
      producto: d.lote.producto.nombre, forma: d.lote.producto.formaFarmaceutica, almacen: d.lote.almacen.nombre, procedencia: d.salida.unidad.nombre, lote: d.lote.codigoLote,
      vencimiento: u.iso(d.lote.fechaVencimiento), cantidad: d.cantidad, precio_unitario: num(d.lote.precioUnitario),
      total: u.redondear(d.cantidad * num(d.lote.precioUnitario)),
    })),
    ...bajas.map((a) => ({
      id: `A-${a.id}`, tipo: 'BAJA', fecha: u.iso(a.fecha), registrado_en: a.creadoEn, usuario: usuarios.get(a.usuarioId) ?? null,
      referencia: `Baja ${a.id}`, documento: a.motivo, partida: a.lote.producto.partida?.codigo ?? null, codigo: a.lote.producto.codigo,
      producto: a.lote.producto.nombre, forma: a.lote.producto.formaFarmaceutica, almacen: a.lote.almacen.nombre, procedencia: `Baja: ${a.tipo.toLowerCase()}`, lote: a.lote.codigoLote,
      vencimiento: u.iso(a.lote.fechaVencimiento), cantidad: a.cantidad, precio_unitario: num(a.lote.precioUnitario),
      total: u.redondear(a.cantidad * num(a.lote.precioUnitario)),
    })),
    ...trfEnt.map((l) => ({
      id: `TE-${l.id}`, tipo: 'TRANSF_ENT', fecha: u.iso(l.transferencia.fecha), registrado_en: l.transferencia.creadoEn, usuario: usuarios.get(l.transferencia.usuarioId) ?? null,
      referencia: `Transf. N.º ${l.transferencia.numero ?? l.transferencia.id}`, documento: l.transferencia.observaciones, partida: l.producto.partida?.codigo ?? null,
      codigo: l.producto.codigo, producto: l.producto.nombre, forma: l.producto.formaFarmaceutica, almacen: l.almacen.nombre,
      procedencia: `Desde ${l.transferencia.origen.nombre}`, lote: l.codigoLote, vencimiento: u.iso(l.fechaVencimiento), cantidad: l.cantidadInicial,
      precio_unitario: num(l.precioUnitario), total: num(l.importeTotal),
    })),
    ...trfSal.map((d) => ({
      id: `TS-${d.id}`, tipo: 'TRANSF_SAL', fecha: u.iso(d.transferencia.fecha), registrado_en: d.transferencia.creadoEn, usuario: usuarios.get(d.transferencia.usuarioId) ?? null,
      referencia: `Transf. N.º ${d.transferencia.numero ?? d.transferencia.id}`, documento: d.transferencia.observaciones, partida: d.loteOrigen.producto.partida?.codigo ?? null,
      codigo: d.loteOrigen.producto.codigo, producto: d.loteOrigen.producto.nombre, forma: d.loteOrigen.producto.formaFarmaceutica, almacen: d.loteOrigen.almacen.nombre,
      procedencia: `Hacia ${d.transferencia.destino.nombre}`, lote: d.loteOrigen.codigoLote, vencimiento: u.iso(d.loteOrigen.fechaVencimiento), cantidad: d.cantidad,
      precio_unitario: num(d.loteOrigen.precioUnitario), total: u.redondear(d.cantidad * num(d.loteOrigen.precioUnitario)),
    })),
    ...rmbs.flatMap((d) => {
      const fila = (tipoMov) => ({
        id: `R-${d.id}-${tipoMov}`, tipo: tipoMov, fecha: u.iso(d.reembolso.fecha), registrado_en: d.reembolso.creadoEn, usuario: usuarios.get(d.reembolso.usuarioId) ?? null,
        referencia: d.reembolso.numero, documento: d.referencia, partida: d.producto.partida?.codigo ?? null,
        codigo: d.producto.codigo, producto: d.producto.nombre, forma: d.producto.formaFarmaceutica,
        almacen: d.reembolso.almacen.nombre, procedencia: d.referencia, lote: 'Reembolso', vencimiento: null,
        cantidad: d.cantidad, precio_unitario: num(d.precioUnitario), total: u.redondear(d.cantidad * num(d.precioUnitario)),
      });
      if (tipo === 'INGRESO') return [fila('REEMBOLSO_INGRESO')];
      if (tipo === 'SALIDA') return [fila('EGRESO_REEMBOLSO')];
      if (tipo === 'REEMBOLSO_INGRESO') return [fila('REEMBOLSO_INGRESO')];
      if (tipo === 'EGRESO_REEMBOLSO') return [fila('EGRESO_REEMBOLSO')];
      return [fila('REEMBOLSO_INGRESO'), fila('EGRESO_REEMBOLSO')];
    }),
  ];
  return filas.sort((a, b) => `${b.fecha ?? ''}-${b.id}`.localeCompare(`${a.fecha ?? ''}-${a.id}`)).slice(0, limite);
}

module.exports = {
  catalogos, buscarProductos, lotesDeProducto, buscarProveedores, crearProveedor, inventario,
  siguienteNumeroIngreso, crearIngreso, listarIngresos, detalleIngreso,
  siguienteNumeroSalida, crearSalida, listarSalidas, detalleSalida, kardex, nombresUsuarios,
  // helpers compartidos con ajustes.service.js
  validarPeriodoAbierto, resolverAlmacen, fechaIso, aFecha, entero, texto, num, invalido, noEncontrado, conflicto,
};
