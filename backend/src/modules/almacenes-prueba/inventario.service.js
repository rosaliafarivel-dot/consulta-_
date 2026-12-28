const c = require('./comun');
const { prisma, Prisma, num, texto, dia, normalizar } = c;

const INCLUIR_LOTES = { lotes: { include: { lote: { select: { codigoLote: true } } } } };
const PRODUCTO_CORTO = { select: { codigo: true, nombre: true, unidad: true } };

const contiene = (valor) => ({ contains: valor, mode: 'insensitive' });
const buscarProducto = (q) => (q ? { OR: [{ codigo: contiene(q) }, { nombre: contiene(q) }, { partida: contiene(q) }] } : {});

function mapMovimiento(m) {
  return {
    id: m.id, fecha: dia(m.fecha), tipo: m.tipo, cantidad: num(m.cantidad), saldo_anterior: num(m.saldoAnterior), saldo_nuevo: num(m.saldoNuevo),
    referencia: m.referencia, observacion: m.observacion, destino: m.destino, proveedor: m.proveedor, usuario: m.usuario,
    lotes: (m.lotes ?? []).map((l) => `${l.lote.codigoLote} (${c.cantidadTexto(l.cantidad)})`).join(', '),
    ...(m.producto ? { codigo: m.producto.codigo, nombre: m.producto.nombre, unidad: m.producto.unidad } : {}),
  };
}

function mapProducto(p) {
  const saldo = p.existencias?.[0];
  return {
    id: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, partida: p.partida, familia: p.familia, precio: num(p.precio),
    stock_minimo: num(p.stockMinimo), saldo_inicial: num(saldo?.saldoInicial ?? 0), existencia: num(saldo?.existencia ?? 0), valor: num(saldo?.valor ?? 0),
  };
}

const productosDeGestion = (gestion, where = {}, orderBy = { nombre: 'asc' }) => prisma.alpProducto.findMany({
  where, orderBy, include: { existencias: { where: { gestion } } },
});

const enMinimo = (p) => p.stock_minimo !== null && p.existencia <= p.stock_minimo;

// ── Inicio ───────────────────────────────────────────────────────

async function inicio(anio) {
  const gestion = await c.resolverGestion(anio);
  const hoy = c.hoyTexto();
  const limite = new Date(c.aFecha(hoy).getTime() + c.DIAS_ALERTA_VENCIMIENTO * 86400000);
  const [filas, recientes, porVencer] = await Promise.all([
    productosDeGestion(gestion),
    prisma.alpMovimiento.findMany({ where: { gestion }, orderBy: [{ fecha: 'desc' }, { id: 'desc' }], take: 6, include: { producto: PRODUCTO_CORTO, ...INCLUIR_LOTES } }),
    prisma.alpLote.findMany({ where: { cantidad: { gt: 0 }, fechaVencimiento: { lte: limite } }, orderBy: { fechaVencimiento: 'asc' }, include: { producto: PRODUCTO_CORTO } }),
  ]);
  const enGestion = filas.filter((p) => p.existencias.length).map(mapProducto);
  const bajos = enGestion.filter(enMinimo);
  const familias = new Map();
  for (const p of filas) familias.set(p.familia, (familias.get(p.familia) ?? 0) + 1);
  return {
    gestion,
    resumen: {
      productos: enGestion.length,
      unidades: enGestion.reduce((s, p) => s + p.existencia, 0),
      valor: enGestion.reduce((s, p) => s + p.valor, 0),
      bajos: bajos.length,
    },
    bajos,
    por_vencer: porVencer.map((l) => ({
      lote: l.codigoLote, fecha_vencimiento: dia(l.fechaVencimiento), cantidad: num(l.cantidad), vencido: dia(l.fechaVencimiento) < hoy, ...l.producto,
    })),
    recientes: recientes.map(mapMovimiento),
    familias: [...familias].map(([familia, cantidad]) => ({ familia, cantidad })).sort((a, b) => b.cantidad - a.cantidad || a.familia.localeCompare(b.familia)).slice(0, 5),
  };
}

// ── Productos ────────────────────────────────────────────────────

async function listarProductos(anio, { q, partida } = {}) {
  const gestion = await c.resolverGestion(anio);
  const [filas, partidas] = await Promise.all([
    productosDeGestion(gestion, { ...buscarProducto(texto(q)), ...(partida ? { partida: String(partida) } : {}) }),
    prisma.alpProducto.findMany({ distinct: ['partida'], select: { partida: true }, orderBy: { partida: 'asc' } }),
  ]);
  return { productos: filas.map(mapProducto), partidas: partidas.map((p) => p.partida) };
}

function leerProducto(datos = {}) {
  const partida = texto(datos.partida, 80);
  const producto = {
    codigo: texto(datos.codigo, 80), nombre: texto(datos.nombre, 180), unidad: texto(datos.unidad, 40), partida, familia: partida,
    precio: c.leerNumero(datos.precio === undefined || datos.precio === '' || datos.precio === null ? 0 : datos.precio, 'El precio', 2),
  };
  if (!producto.codigo || !producto.nombre || !producto.unidad || !partida) throw c.invalido('Completa código, producto, unidad y Familia/Partida.');
  return producto;
}

/** El sistema original no distingue mayúsculas en los códigos. */
async function exigirCodigoLibre(tx, codigo, exceptoId = 0) {
  const otro = await tx.alpProducto.findFirst({ where: { codigo: { equals: codigo, mode: 'insensitive' }, id: { not: exceptoId } } });
  if (otro) throw c.conflicto('Ya existe un producto con ese código.');
}

async function sinCodigoRepetido(operacion) {
  try {
    return await operacion();
  } catch (err) {
    if (err?.code === 'P2002') throw c.conflicto('Ya existe un producto con ese código.');
    throw err;
  }
}

/** Alta sin existencias: estas solo entran con un movimiento, su lote y su vencimiento. */
async function altaProducto(tx, producto, gestion) {
  await exigirCodigoLibre(tx, producto.codigo);
  const nuevo = await tx.alpProducto.create({ data: producto });
  await tx.alpExistencia.create({ data: { productoId: nuevo.id, gestion } });
  return nuevo;
}

async function crearProducto(anio, datos, usuario) {
  const producto = leerProducto(datos);
  const gestion = await c.resolverGestion(anio);
  return sinCodigoRepetido(() => prisma.$transaction(async (tx) => {
    await c.exigirGestionAbierta(tx, gestion);
    const nuevo = await altaProducto(tx, producto, gestion);
    await c.auditar(tx, usuario, 'producto_creado', `Registró producto ${producto.codigo} · ${producto.nombre}.`);
    return mapProducto(nuevo);
  }, c.OPCIONES_TX));
}

async function editarProducto(anio, productoId, datos, usuario) {
  const id = c.leerId(productoId);
  const producto = leerProducto(datos);
  const gestion = await c.resolverGestion(anio);
  return sinCodigoRepetido(() => prisma.$transaction(async (tx) => {
    await c.exigirGestionAbierta(tx, gestion);
    await c.bloquearProducto(tx, id);
    await exigirCodigoLibre(tx, producto.codigo, id);
    const actualizado = await tx.alpProducto.update({ where: { id }, data: producto });
    const saldo = await tx.alpExistencia.findFirst({ where: { productoId: id, gestion } });
    // Como en el sistema original, el nuevo precio revalúa la existencia de la gestión abierta.
    if (saldo) await tx.alpExistencia.update({ where: { id: saldo.id }, data: { valor: saldo.existencia.times(producto.precio) } });
    await c.auditar(tx, usuario, 'producto_editado', `Actualizó el producto ${producto.codigo} · ${producto.nombre}.`);
    return mapProducto(actualizado);
  }, c.OPCIONES_TX));
}

async function guardarStockMinimo(anio, productoId, valor, usuario) {
  const id = c.leerId(productoId);
  const minimo = valor === null || valor === undefined || valor === '' ? null : c.leerNumero(valor, 'El stock mínimo');
  const gestion = await c.resolverGestion(anio);
  await prisma.$transaction(async (tx) => {
    await c.exigirGestionAbierta(tx, gestion);
    const p = await tx.alpProducto.update({ where: { id }, data: { stockMinimo: minimo } });
    const detalle = minimo === null ? 'Quitó el mínimo de reposición' : `Estableció el mínimo de reposición en ${c.cantidadTexto(minimo)}`;
    await c.auditar(tx, usuario, 'stock_minimo', `${detalle} para ${p.codigo} · ${p.nombre}.`);
  }, c.OPCIONES_TX);
}

async function eliminarProducto(anio, productoId, usuario) {
  const id = c.leerId(productoId);
  const gestion = await c.resolverGestion(anio);
  await prisma.$transaction(async (tx) => {
    await c.exigirGestionAbierta(tx, gestion);
    await c.bloquearProducto(tx, id);
    const [movimientos, pedidos, inicial] = await Promise.all([
      tx.alpMovimiento.count({ where: { productoId: id } }),
      tx.alpSolicitudItem.count({ where: { productoId: id } }),
      tx.alpExistencia.count({ where: { productoId: id, OR: [{ existencia: { gt: 0 } }, { saldoInicial: { gt: 0 } }] } }),
    ]);
    if (movimientos || pedidos || inicial) throw c.conflicto('No se puede eliminar un producto que ya tiene movimientos, existencias o solicitudes.');
    const p = await tx.alpProducto.delete({ where: { id } });
    await c.auditar(tx, usuario, 'producto_eliminado', `Eliminó el producto ${p.codigo} · ${p.nombre}.`);
  }, c.OPCIONES_TX);
}

// ── Lotes ────────────────────────────────────────────────────────

function rango(desde, hasta) {
  const a = c.fechaOpcional(desde);
  const b = c.fechaOpcional(hasta);
  if (a && b && a > b) throw c.invalido('Revisa las fechas: la fecha inicial no puede ser posterior a la fecha final.');
  return a || b ? { ...(a ? { gte: a } : {}), ...(b ? { lte: b } : {}) } : null;
}

async function listarLotes({ desde, hasta } = {}) {
  const fechas = rango(desde, hasta);
  const filas = await prisma.alpLote.findMany({
    where: { cantidad: { gt: 0 }, ...(fechas ? { fechaVencimiento: fechas } : {}) },
    orderBy: [{ fechaVencimiento: 'asc' }, { codigoLote: 'asc' }], include: { producto: PRODUCTO_CORTO },
  });
  const hoy = c.aFecha(c.hoyTexto());
  return filas.map((l) => {
    const dias = Math.round((l.fechaVencimiento - hoy) / 86400000);
    return {
      id: l.id, lote: l.codigoLote, fecha_vencimiento: dia(l.fechaVencimiento), cantidad: num(l.cantidad), dias_restantes: dias,
      estado: dias < 0 ? 'vencido' : dias <= c.DIAS_ALERTA_VENCIMIENTO ? 'por_vencer' : 'vigente', ...l.producto,
    };
  });
}

/** Salidas por lote. `usuario` = id de la persona, o -1 para las que no tienen registro de quién entregó. */
async function listarEntregas({ usuario, desde, hasta } = {}) {
  const fechas = rango(desde, hasta);
  const persona = Number(usuario);
  const [filas, personas] = await Promise.all([
    prisma.alpMovimientoLote.findMany({
      where: { movimiento: { is: {
        tipo: 'salida', ...(persona === -1 ? { usuarioId: null } : persona ? { usuarioId: persona } : {}), ...(fechas ? { fecha: fechas } : {}),
      } } },
      include: { lote: true, movimiento: { include: { producto: PRODUCTO_CORTO } } },
      orderBy: [{ movimiento: { fecha: 'desc' } }, { movimientoId: 'desc' }], take: 500,
    }),
    prisma.alpMovimiento.findMany({ where: { tipo: 'salida', usuarioId: { not: null } }, distinct: ['usuarioId'], select: { usuarioId: true, usuario: true }, orderBy: { usuarioId: 'asc' } }),
  ]);
  return {
    entregas: filas.map((f) => ({
      fecha: dia(f.movimiento.fecha), usuario: f.movimiento.usuario || 'Usuario no registrado', destino: f.movimiento.destino, lote: f.lote.codigoLote,
      fecha_vencimiento: dia(f.lote.fechaVencimiento), cantidad: num(f.cantidad), ...f.movimiento.producto,
    })),
    usuarios: personas.map((p) => ({ id: p.usuarioId, nombre: p.usuario })),
  };
}

// ── Movimientos ──────────────────────────────────────────────────

async function listarMovimientos(anio, { q } = {}) {
  const gestion = await c.resolverGestion(anio);
  const buscado = texto(q);
  const filas = await prisma.alpMovimiento.findMany({
    where: { gestion, ...(buscado ? { producto: { is: buscarProducto(buscado) } } : {}) },
    orderBy: { id: 'desc' }, take: 30, include: { producto: PRODUCTO_CORTO, ...INCLUIR_LOTES },
  });
  return filas.map(mapMovimiento);
}

async function registrarMovimiento(anio, datos = {}, usuario) {
  const gestion = await c.resolverGestion(anio);
  const productoId = c.leerId(datos.producto_id, 'Selecciona un producto de la lista.');
  const { tipo } = datos;
  const cantidad = c.leerNumero(datos.cantidad, 'La cantidad');
  if (!['entrada', 'salida'].includes(tipo) || cantidad.lte(0)) throw c.invalido('Selecciona un tipo válido e indica una cantidad mayor que cero.');
  const fecha = c.leerFecha(datos.fecha || c.hoyTexto(), 'Indica una fecha válida para el movimiento.');
  if (fecha.getUTCFullYear() !== gestion) throw c.invalido(`La fecha debe corresponder a la gestión ${gestion} seleccionada.`);
  const referencia = texto(datos.referencia, 120);
  const observacion = texto(datos.observacion, 500);
  const destino = texto(datos.destino, 120);
  const proveedor = texto(datos.proveedor, 160);
  const codigoLote = texto(datos.codigo_lote, 100);
  let vencimiento = null;
  if (tipo === 'entrada') {
    if (!codigoLote || !datos.fecha_vencimiento) throw c.invalido('Para registrar una entrada, indica el número de lote y su fecha de vencimiento.');
    vencimiento = c.leerFecha(datos.fecha_vencimiento, 'La fecha de vencimiento no es válida.');
    if (dia(vencimiento) < c.hoyTexto()) throw c.invalido('No se puede registrar una entrada con un lote ya vencido.');
  }

  return prisma.$transaction(async (tx) => {
    await c.exigirGestionAbierta(tx, gestion);
    await c.bloquearProducto(tx, productoId);
    const producto = await tx.alpProducto.findUnique({ where: { id: productoId } });
    const saldo = await tx.alpExistencia.findFirst({ where: { productoId, gestion } });
    if (!saldo) throw c.conflicto(`El producto no pertenece a la gestión ${gestion}.`);
    const ultimo = await tx.alpMovimiento.findFirst({ where: { productoId, gestion }, orderBy: { fecha: 'desc' } });
    if (ultimo && fecha < ultimo.fecha) {
      throw c.invalido(`La fecha debe ser igual o posterior al último movimiento de este producto (${dia(ultimo.fecha)}).`);
    }

    let antes = saldo.existencia;
    let despues;
    if (tipo === 'entrada') {
      despues = antes.plus(cantidad);
      const existente = await tx.alpLote.findFirst({ where: { productoId, codigoLote } });
      if (existente && dia(existente.fechaVencimiento) !== dia(vencimiento)) throw c.conflicto('Ese número de lote ya existe con otra fecha de vencimiento.');
      const lote = existente
        ? await tx.alpLote.update({ where: { id: existente.id }, data: { cantidad: { increment: cantidad } } })
        : await tx.alpLote.create({ data: { productoId, codigoLote, fechaVencimiento: vencimiento, cantidad } });
      const movimiento = await tx.alpMovimiento.create({ data: {
        productoId, gestion, tipo, cantidad, saldoAnterior: antes, saldoNuevo: despues, referencia, observacion, destino, proveedor, fecha,
        usuarioId: usuario.id, usuario: usuario.nombre,
      } });
      await tx.alpMovimientoLote.create({ data: { movimientoId: movimiento.id, loteId: lote.id, cantidad } });
      await tx.alpExistencia.update({ where: { id: saldo.id }, data: { existencia: despues, valor: saldo.valor.plus(cantidad.times(producto.precio)) } });
    } else {
      if (antes.lt(cantidad)) throw c.conflicto(`Existencia insuficiente. Disponible: ${c.cantidadTexto(antes)}.`);
      const { partes, falta } = c.repartirLotes(await c.lotesVigentes(tx, productoId), cantidad);
      if (falta.gt(0)) throw c.conflicto(`Lotes vigentes insuficientes. Disponible para entrega: ${c.cantidadTexto(cantidad.minus(falta))}.`);
      ({ antes, despues } = await c.registrarSalida(tx, { productoId, gestion, partes, referencia, observacion, destino, proveedor, fecha, usuario }));
    }
    await c.auditar(tx, usuario, 'movimiento',
      `Registró ${tipo} de ${c.cantidadTexto(cantidad)} para ${producto.codigo} · ${producto.nombre}; saldo ${c.cantidadTexto(antes)} → ${c.cantidadTexto(despues)}.`);
    return { saldo_anterior: num(antes), saldo_nuevo: num(despues) };
  }, c.OPCIONES_TX);
}

// ── Kardex ───────────────────────────────────────────────────────

async function kardexGeneral(anio) {
  const gestion = await c.resolverGestion(anio);
  const filas = await productosDeGestion(gestion, { existencias: { some: { gestion } } });
  const grupos = new Map();
  const totales = { inicial: 0, inicial_bs: 0, final: 0, final_bs: 0 };
  for (const p of filas) {
    const s = p.existencias[0];
    const valores = { inicial: num(s.saldoInicial), inicial_bs: num(s.saldoInicialBs), final: num(s.existencia), final_bs: num(s.valor) };
    const g = grupos.get(p.partida) ?? { partida: p.partida, descripcion: p.familia || p.partida, inicial: 0, inicial_bs: 0, final: 0, final_bs: 0 };
    for (const k of Object.keys(totales)) { g[k] += valores[k]; totales[k] += valores[k]; }
    grupos.set(p.partida, g);
  }
  return { gestion, filas: [...grupos.values()].sort((a, b) => a.partida.localeCompare(b.partida)), totales };
}

/** Busca por código exacto, luego por partida, luego por código sin guiones y al final por parecido. */
async function kardexProducto(anio, { producto, q } = {}) {
  const gestion = await c.resolverGestion(anio);
  const buscado = texto(q);
  let elegido = null;
  let coincidencias = [];
  if (producto) {
    [elegido] = await productosDeGestion(gestion, { id: c.leerId(producto) });
  } else if (buscado) {
    [elegido] = await productosDeGestion(gestion, { codigo: buscado });
    if (!elegido) coincidencias = await productosDeGestion(gestion, { partida: buscado }, { codigo: 'asc' });
    if (!elegido && !coincidencias.length) {
      const plano = normalizar(buscado);
      const codigos = plano ? await prisma.alpProducto.findMany({ select: { id: true, codigo: true } }) : [];
      const igual = codigos.find((p) => normalizar(p.codigo) === plano);
      if (igual) [elegido] = await productosDeGestion(gestion, { id: igual.id });
      else coincidencias = await productosDeGestion(gestion, { OR: [{ codigo: { startsWith: buscado, mode: 'insensitive' } }, { nombre: contiene(buscado) }] }, { codigo: 'asc' });
    }
  }
  if (!elegido) return { gestion, producto: null, coincidencias: coincidencias.map(mapProducto), movimientos: [] };
  const movimientos = (await prisma.alpMovimiento.findMany({
    where: { productoId: elegido.id, gestion }, orderBy: [{ fecha: 'asc' }, { id: 'asc' }], include: INCLUIR_LOTES,
  })).map(mapMovimiento);
  const sumar = (tipo) => movimientos.filter((m) => m.tipo === tipo).reduce((s, m) => s.plus(m.cantidad), new Prisma.Decimal(0)).toNumber();
  return { gestion, producto: mapProducto(elegido), coincidencias: [], movimientos, totales: { entradas: sumar('entrada'), salidas: sumar('salida') } };
}

// ── Gestiones ────────────────────────────────────────────────────

async function listarGestiones() {
  const [gestiones, sumas] = await Promise.all([
    prisma.alpGestion.findMany({ orderBy: { anio: 'desc' } }),
    prisma.alpExistencia.groupBy({ by: ['gestion'], _count: { _all: true }, _sum: { existencia: true, valor: true } }),
  ]);
  return gestiones.map((g, i) => {
    const s = sumas.find((x) => x.gestion === g.anio);
    return {
      anio: g.anio, abierta: i === 0 && !g.cerradaEn, ultima: i === 0, cerrada_en: g.cerradaEn, cerrada_por: g.cerradaPor,
      productos: s?._count._all ?? 0, unidades: num(s?._sum.existencia ?? 0), valor: num(s?._sum.valor ?? 0),
    };
  });
}

async function iniciarGestion(valor, usuario) {
  const anio = Number(valor);
  if (!Number.isInteger(anio) || anio < 1900 || anio > 2200) throw c.invalido('Escribe un año válido entre 1900 y 2200.');
  await prisma.$transaction(async (tx) => {
    if (await tx.alpGestion.count()) throw c.conflicto('La primera gestión ya fue iniciada.');
    await tx.alpGestion.create({ data: { anio } });
    await c.auditar(tx, usuario, 'gestion_iniciada', `Inició la primera gestión ${anio}.`);
  }, c.OPCIONES_TX);
}

async function cerrarGestion(valor, usuario) {
  const anio = Number(valor);
  await prisma.$transaction(async (tx) => {
    const ultima = await c.ultimaGestion(tx);
    if (!ultima || ultima.anio !== anio) throw c.conflicto('Solo se puede cerrar la gestión más reciente.');
    // El UPDATE espera a los movimientos en curso, que retienen la gestión.
    const { count } = await tx.alpGestion.updateMany({ where: { id: ultima.id, cerradaEn: null }, data: { cerradaEn: new Date(), cerradaPor: usuario.nombre } });
    if (!count) throw c.conflicto(`La gestión ${anio} ya está cerrada y no se puede reabrir.`);
    await c.auditar(tx, usuario, 'gestion_cerrada', `Cerró definitivamente la gestión ${anio}.`);
  }, c.OPCIONES_TX);
}

/** Abre el año siguiente: el saldo final de la última gestión pasa a ser el inicial. */
async function abrirSiguiente(usuario) {
  return prisma.$transaction(async (tx) => {
    const ultima = await c.ultimaGestion(tx);
    if (!ultima) throw c.conflicto('Todavía no hay una gestión de origen.');
    if (!ultima.cerradaEn) throw c.conflicto(`Cierra definitivamente la gestión ${ultima.anio} antes de abrir la siguiente.`);
    const anio = ultima.anio + 1;
    await tx.alpGestion.create({ data: { anio } });
    const saldos = await tx.alpExistencia.findMany({ where: { gestion: ultima.anio } });
    for (const s of saldos) {
      await tx.alpExistencia.create({ data: {
        productoId: s.productoId, gestion: anio, saldoInicial: s.existencia, saldoInicialBs: s.valor, existencia: s.existencia, valor: s.valor,
      } });
    }
    await c.auditar(tx, usuario, 'gestion_abierta', `Abrió la gestión ${anio} desde ${ultima.anio}.`);
    return { anio, productos: saldos.length };
  }, { maxWait: 10000, timeout: 120000 });
}

module.exports = {
  inicio, listarProductos, crearProducto, editarProducto, guardarStockMinimo, eliminarProducto, altaProducto, listarLotes, listarEntregas,
  listarMovimientos, registrarMovimiento, kardexGeneral, kardexProducto, listarGestiones, iniciarGestion, cerrarGestion, abrirSiguiente,
  productosDeGestion, mapProducto, enMinimo, rango,
};
