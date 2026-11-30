const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const u = require('../../utils/cafeteria');

/**
 * Cafetería (portada del PHP «ventas-master»). Correcciones respecto al original:
 *  - El carrito vive en el cliente; el servidor RECALCULA precios y totales desde la base.
 *  - El stock se descuenta de forma atómica (updateMany ... stock >= cantidad): dos cajeros
 *    no pueden vender la última unidad a la vez ni dejar el stock en negativo.
 *  - Venta, detalle, stock, kardex, puntos y notificaciones van en UNA transacción.
 *  - Cancelar una venta devuelve el stock (movimiento 'devolucion') y revierte los puntos.
 *  - Los estados solo avanzan en orden; no se puede «des-entregar» ni cancelar lo entregado.
 *  - Un solo turno de caja abierto por usuario (índice único parcial en la migración).
 */

// backend/uploads/cafeteria — fuera de cualquier ruta estática: las imágenes solo salen por la API, con JWT.
const IMAGENES_DIR = path.resolve(__dirname, '../../../uploads/cafeteria');
const DIAS_RETENCION_NOTIFICACIONES = 30;

const noEncontrado = (code, mensaje) => new ApiError(404, code, mensaje);
const conflicto = (code, mensaje) => new ApiError(409, code, mensaje);

// ── Mapeos: la API expone los nombres con prefijo, como el resto de INTEGRA ──
const dec = (d) => (d === null || d === undefined ? null : Number(d).toFixed(2));

const mapCategoria = (c) => ({ ctg_id: c.id, ctg_nombre: c.nombre, ctg_activo: c.activo });

const mapArticulo = (a) => ({
  art_id: a.id, art_categoria_id: a.categoriaId, art_nombre: a.nombre, art_descripcion: a.descripcion,
  art_imagen: a.imagen, art_precio: dec(a.precio), art_stock: a.stock, art_stock_minimo: a.stockMinimo,
  art_activo: a.activo,
});

const mapCliente = (c) => ({
  cli_id: c.id, cli_nombre: c.nombre, cli_apellido: c.apellido, cli_telefono: c.telefono,
  cli_email: c.email, cli_puntos: c.puntos,
});

const mapCaja = (c) => ({
  cja_id: c.id, cja_usuario_id: c.usuarioId, cja_monto_apertura: dec(c.montoApertura),
  cja_monto_cierre_sistema: dec(c.montoCierreSistema), cja_monto_cierre_real: dec(c.montoCierreReal),
  cja_diferencia: dec(c.diferencia), cja_abierta_en: c.abiertaEn, cja_cerrada_en: c.cerradaEn,
  cja_estado: c.estado, cja_observaciones: c.observaciones,
});

const mapPromocion = (p) => ({
  prm_id: p.id, prm_nombre: p.nombre, prm_tipo: p.tipo, prm_valor: dec(p.valor),
  prm_articulo_id: p.articuloId, prm_monto_minimo_compra: dec(p.montoMinimoCompra),
  prm_solo_clientes_frecuentes: p.soloClientesFrecuentes,
  prm_fecha_inicio: p.fechaInicio.toISOString().slice(0, 10),
  prm_fecha_fin: p.fechaFin.toISOString().slice(0, 10), prm_activo: p.activo,
});

const mapVenta = (v) => ({
  vnt_id: v.id, vnt_cliente_id: v.clienteId, vnt_caja_id: v.cajaId, vnt_promocion_id: v.promocionId,
  vnt_tipo_entrega: v.tipoEntrega, vnt_numero_mesa: v.numeroMesa, vnt_subtotal: dec(v.subtotal),
  vnt_descuento: dec(v.descuento), vnt_total: dec(v.total), vnt_metodo_pago: v.metodoPago,
  vnt_estado: v.estado, vnt_fecha: v.fecha,
  detalles: (v.detalles || []).map((d) => ({
    dtv_articulo_id: d.articuloId, dtv_cantidad: d.cantidad, dtv_precio_unitario: dec(d.precioUnitario),
    dtv_subtotal: dec(d.subtotal), articulo: d.articulo ? { art_nombre: d.articulo.nombre } : undefined,
  })),
});

/** Fecha de hoy (Bolivia) como Date a medianoche UTC, comparable con columnas @db.Date. */
function hoy() {
  const iso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
  return new Date(`${iso}T00:00:00.000Z`);
}

// ── Categorías ───────────────────────────────────────────────────────
async function listarCategorias({ incluirInactivas = false } = {}) {
  const r = await prisma.cafCategoria.findMany({ where: incluirInactivas ? {} : { activo: true }, orderBy: { nombre: 'asc' } });
  return r.map(mapCategoria);
}

async function crearCategoria(usuarioId, body) {
  const nombre = u.textoRequerido(body.ctg_nombre, 'ctg_nombre', 100);
  return mapCategoria(await prisma.cafCategoria.create({ data: { usuarioId, nombre } }));
}

async function actualizarCategoria(id, body) {
  const existente = await prisma.cafCategoria.findUnique({ where: { id: Number(id) } });
  if (!existente) throw noEncontrado('categoria_no_encontrada', 'La categoría no existe');
  const data = {};
  if (body.ctg_nombre !== undefined) data.nombre = u.textoRequerido(body.ctg_nombre, 'ctg_nombre', 100);
  if (typeof body.ctg_activo === 'boolean') data.activo = body.ctg_activo;
  return mapCategoria(await prisma.cafCategoria.update({ where: { id: existente.id }, data }));
}

// ── Artículos e inventario ───────────────────────────────────────────
async function listarArticulos({ incluirInactivos = false } = {}) {
  const r = await prisma.cafArticulo.findMany({ where: incluirInactivos ? {} : { activo: true }, orderBy: { nombre: 'asc' } });
  return r.map(mapArticulo);
}

async function crearArticulo(usuarioId, body) {
  const categoriaId = u.entero(body.art_categoria_id, 'art_categoria_id', { min: 1 });
  if (!(await prisma.cafCategoria.findUnique({ where: { id: categoriaId } }))) {
    throw noEncontrado('categoria_no_encontrada', 'La categoría no existe');
  }
  const stock = u.entero(body.art_stock ?? 0, 'art_stock');
  const creado = await prisma.$transaction(async (tx) => {
    const a = await tx.cafArticulo.create({
      data: {
        categoriaId, usuarioId,
        nombre: u.textoRequerido(body.art_nombre, 'art_nombre', 100),
        descripcion: u.textoOpcional(body.art_descripcion, 'art_descripcion', 500),
        precio: u.monto(body.art_precio, 'art_precio'),
        stock,
        stockMinimo: u.entero(body.art_stock_minimo ?? 5, 'art_stock_minimo'),
      },
    });
    if (stock > 0) {
      await tx.cafMovimiento.create({ data: { articuloId: a.id, usuarioId, tipo: 'entrada', cantidad: stock, motivo: 'Stock inicial' } });
    }
    return a;
  });
  return mapArticulo(creado);
}

async function actualizarArticulo(id, body) {
  const existente = await prisma.cafArticulo.findUnique({ where: { id: Number(id) } });
  if (!existente) throw noEncontrado('articulo_no_encontrado', 'El artículo no existe');
  const data = {};
  if (body.art_nombre !== undefined) data.nombre = u.textoRequerido(body.art_nombre, 'art_nombre', 100);
  if (body.art_descripcion !== undefined) data.descripcion = u.textoOpcional(body.art_descripcion, 'art_descripcion', 500);
  // La imagen NO se edita como texto: solo con subirImagenArticulo / quitarImagenArticulo.
  if (body.art_precio !== undefined) data.precio = u.monto(body.art_precio, 'art_precio');
  if (body.art_stock_minimo !== undefined) data.stockMinimo = u.entero(body.art_stock_minimo, 'art_stock_minimo');
  if (body.art_categoria_id !== undefined) data.categoriaId = u.entero(body.art_categoria_id, 'art_categoria_id', { min: 1 });
  if (typeof body.art_activo === 'boolean') data.activo = body.art_activo;
  // El stock NO se edita aquí: solo cambia con ajustarStock (deja rastro en el kardex).
  return mapArticulo(await prisma.cafArticulo.update({ where: { id: existente.id }, data }));
}

// ── Imagen del artículo ──────────────────────────────────────────────
async function subirImagenArticulo(articuloId, archivo) {
  if (!archivo?.buffer) throw new ApiError(400, 'imagen_invalida', 'Falta la imagen (campo «imagen»)');
  if (archivo.buffer.length > u.IMAGEN_MAX_BYTES) throw new ApiError(413, 'imagen_muy_grande', 'La imagen no puede superar 2 MB');
  const tipo = u.detectarImagen(archivo.buffer);
  if (!tipo) throw new ApiError(400, 'imagen_invalida', 'Solo se aceptan imágenes JPG, PNG o WebP');

  const art = await prisma.cafArticulo.findUnique({ where: { id: Number(articuloId) } });
  if (!art) throw noEncontrado('articulo_no_encontrado', 'El artículo no existe');

  const nombre = `${crypto.randomUUID()}.${tipo.ext}`;
  await fs.promises.mkdir(IMAGENES_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(IMAGENES_DIR, nombre), archivo.buffer);
  let actualizado;
  try {
    actualizado = await prisma.cafArticulo.update({ where: { id: art.id }, data: { imagen: nombre } });
  } catch (e) {
    fs.promises.unlink(path.join(IMAGENES_DIR, nombre)).catch(() => {});
    throw e;
  }
  borrarArchivoImagen(art.imagen);
  return mapArticulo(actualizado);
}

async function quitarImagenArticulo(articuloId) {
  const art = await prisma.cafArticulo.findUnique({ where: { id: Number(articuloId) } });
  if (!art) throw noEncontrado('articulo_no_encontrado', 'El artículo no existe');
  const actualizado = await prisma.cafArticulo.update({ where: { id: art.id }, data: { imagen: null } });
  borrarArchivoImagen(art.imagen);
  return mapArticulo(actualizado);
}

/** Borra del disco solo nombres generados por el servidor; cualquier otro valor se ignora. */
function borrarArchivoImagen(nombre) {
  if (u.nombreImagenValido(nombre)) fs.promises.unlink(path.join(IMAGENES_DIR, nombre)).catch(() => {});
}

/** Ruta absoluta y tipo para servir la imagen; nunca devuelve rutas fuera de IMAGENES_DIR. */
async function rutaImagenArticulo(articuloId) {
  const art = await prisma.cafArticulo.findUnique({ where: { id: Number(articuloId) } });
  if (!art || !u.nombreImagenValido(art.imagen)) throw noEncontrado('imagen_no_encontrada', 'El artículo no tiene imagen');
  return { rutaAbsoluta: path.join(IMAGENES_DIR, art.imagen), mime: u.mimeDeImagen(art.imagen) };
}

/** Entrada, salida o ajuste manual de stock, siempre con su renglón de kardex. */
async function ajustarStock(usuarioId, articuloId, body) {
  const tipo = u.enumerado(body.tipo, u.TIPOS_AJUSTE, 'tipo');
  const cantidad = u.entero(body.cantidad, 'cantidad', { min: 1 });
  const motivo = u.textoOpcional(body.motivo, 'motivo');

  return prisma.$transaction(async (tx) => {
    const art = await tx.cafArticulo.findUnique({ where: { id: Number(articuloId) } });
    if (!art) throw noEncontrado('articulo_no_encontrado', 'El artículo no existe');

    if (tipo === 'entrada') {
      await tx.cafArticulo.update({ where: { id: art.id }, data: { stock: { increment: cantidad } } });
    } else if (tipo === 'salida') {
      const { count } = await tx.cafArticulo.updateMany({ where: { id: art.id, stock: { gte: cantidad } }, data: { stock: { decrement: cantidad } } });
      if (count === 0) throw conflicto('stock_insuficiente', `Stock insuficiente de ${art.nombre}`);
    } else {
      // 'ajuste': la cantidad es el NUEVO stock contado (inventario físico).
      await tx.cafArticulo.update({ where: { id: art.id }, data: { stock: cantidad } });
    }
    await tx.cafMovimiento.create({ data: { articuloId: art.id, usuarioId, tipo, cantidad, motivo } });
    return mapArticulo(await tx.cafArticulo.findUnique({ where: { id: art.id } }));
  });
}

async function listarMovimientos(articuloId) {
  const r = await prisma.cafMovimiento.findMany({ where: { articuloId: Number(articuloId) }, orderBy: { fecha: 'desc' }, take: 200 });
  return r.map((m) => ({ mvi_id: m.id, mvi_tipo: m.tipo, mvi_cantidad: m.cantidad, mvi_motivo: m.motivo, mvi_fecha: m.fecha }));
}

// ── Clientes ─────────────────────────────────────────────────────────
async function buscarClientes(q) {
  const t = String(q ?? '').trim();
  const where = t
    ? { OR: [
        { nombre: { contains: t, mode: 'insensitive' } }, { apellido: { contains: t, mode: 'insensitive' } },
        { telefono: { contains: t } }, { email: { contains: t, mode: 'insensitive' } },
      ] }
    : {};
  const r = await prisma.cafCliente.findMany({ where, orderBy: { nombre: 'asc' }, take: 20 });
  return r.map(mapCliente);
}

async function crearCliente(usuarioId, body) {
  return mapCliente(await prisma.cafCliente.create({
    data: {
      usuarioId,
      email: u.emailOpcional(body.cli_email, 'cli_email'),
      nombre: u.textoRequerido(body.cli_nombre, 'cli_nombre', 120),
      apellido: u.textoOpcional(body.cli_apellido, 'cli_apellido', 120),
      telefono: u.textoOpcional(body.cli_telefono, 'cli_telefono', 30),
    },
  }));
}

/** Edita datos de contacto. Los puntos NO se tocan aquí: solo cambian con compras y cancelaciones. */
async function actualizarCliente(id, body) {
  const existente = await prisma.cafCliente.findUnique({ where: { id: Number(id) } });
  if (!existente) throw noEncontrado('cliente_no_encontrado', 'El cliente no existe');
  const data = {};
  if (body.cli_nombre !== undefined) data.nombre = u.textoRequerido(body.cli_nombre, 'cli_nombre', 120);
  if (body.cli_apellido !== undefined) data.apellido = u.textoOpcional(body.cli_apellido, 'cli_apellido', 120);
  if (body.cli_telefono !== undefined) data.telefono = u.textoOpcional(body.cli_telefono, 'cli_telefono', 30);
  if (body.cli_email !== undefined) data.email = u.emailOpcional(body.cli_email, 'cli_email');
  return mapCliente(await prisma.cafCliente.update({ where: { id: existente.id }, data }));
}

// ── Caja ─────────────────────────────────────────────────────────────
async function turnoActivo(usuarioId) {
  const c = await prisma.cafCaja.findFirst({ where: { usuarioId, estado: 'abierta' } });
  return c ? mapCaja(c) : null;
}

async function abrirCaja(usuarioId, body) {
  const montoApertura = u.monto(body.montoApertura ?? 0, 'montoApertura');
  if (await prisma.cafCaja.findFirst({ where: { usuarioId, estado: 'abierta' } })) {
    throw conflicto('turno_abierto', 'Ya tienes un turno de caja abierto');
  }
  try {
    return mapCaja(await prisma.cafCaja.create({ data: { usuarioId, montoApertura } }));
  } catch (e) {
    // Carrera entre dos clics: la cubre el índice único parcial caf_cajas_un_turno_abierto_uq.
    if (e.code === 'P2002') throw conflicto('turno_abierto', 'Ya tienes un turno de caja abierto');
    throw e;
  }
}

async function resumenDeCaja(cajaId) {
  const grupos = await prisma.cafVenta.groupBy({
    by: ['metodoPago'],
    where: { cajaId, estado: { not: 'cancelado' } },
    _sum: { total: true },
    _count: true,
  });
  const centavos = (m) => u.aCentavos(grupos.find((g) => g.metodoPago === m)?._sum.total ?? 0);
  const efectivo = centavos('efectivo');
  const tarjeta = centavos('tarjeta');
  const transferencia = centavos('transferencia');
  return {
    total_ventas: grupos.reduce((a, g) => a + g._count, 0),
    total_efectivo: u.deCentavos(efectivo),
    total_tarjeta: u.deCentavos(tarjeta),
    total_transferencia: u.deCentavos(transferencia),
    total_general: u.deCentavos(efectivo + tarjeta + transferencia),
  };
}

async function resumenTurnoActivo(usuarioId) {
  const caja = await prisma.cafCaja.findFirst({ where: { usuarioId, estado: 'abierta' } });
  if (!caja) throw noEncontrado('sin_turno', 'No tienes un turno de caja abierto');
  return { caja: mapCaja(caja), resumen: await resumenDeCaja(caja.id) };
}

async function cerrarCaja(usuarioId, cajaId, body) {
  const real = u.monto(body.montoCierreReal, 'montoCierreReal');
  const caja = await prisma.cafCaja.findUnique({ where: { id: Number(cajaId) } });
  if (!caja || caja.estado !== 'abierta') throw noEncontrado('turno_no_encontrado', 'El turno no existe o ya está cerrado');
  if (caja.usuarioId !== usuarioId) throw new ApiError(403, 'no_autorizado', 'Solo puedes cerrar tu propio turno');

  const resumen = await resumenDeCaja(caja.id);
  // Igual que el PHP: el cuadre solo cuenta el efectivo (lo demás no pasa por el cajón).
  const sistema = u.aCentavos(caja.montoApertura) + u.aCentavos(resumen.total_efectivo);
  const diferencia = u.aCentavos(real) - sistema;

  // updateMany con estado='abierta' evita doble cierre si llegan dos peticiones a la vez.
  const { count } = await prisma.cafCaja.updateMany({
    where: { id: caja.id, estado: 'abierta' },
    data: {
      montoCierreSistema: u.deCentavos(sistema), montoCierreReal: real, diferencia: u.deCentavos(diferencia),
      cerradaEn: new Date(), estado: 'cerrada', observaciones: u.textoOpcional(body.observaciones, 'observaciones', 500),
    },
  });
  if (count === 0) throw conflicto('turno_cerrado', 'El turno ya fue cerrado');
  return { caja: mapCaja(await prisma.cafCaja.findUnique({ where: { id: caja.id } })), resumen };
}

async function historialCajas(usuarioId, esAdmin) {
  const r = await prisma.cafCaja.findMany({
    where: esAdmin ? {} : { usuarioId },
    orderBy: { abiertaEn: 'desc' },
    take: 50,
  });
  return r.map(mapCaja);
}

// ── Promociones ──────────────────────────────────────────────────────
async function listarPromociones() {
  const r = await prisma.cafPromocion.findMany({ orderBy: { fechaInicio: 'desc' } });
  return r.map(mapPromocion);
}

/** Valida el cuerpo completo de una promoción y devuelve los datos listos para Prisma. */
async function datosDePromocion(body) {
  const tipo = u.enumerado(body.prm_tipo, u.TIPOS_PROMOCION, 'prm_tipo');
  const valor = u.monto(body.prm_valor, 'prm_valor', { permitirCero: false });
  if (tipo === 'porcentaje' && valor > 100) throw new ApiError(400, 'datos_invalidos', 'prm_valor no puede superar 100%');
  const fechaInicio = u.fechaDia(body.prm_fecha_inicio, 'prm_fecha_inicio');
  const fechaFin = u.fechaDia(body.prm_fecha_fin, 'prm_fecha_fin');
  if (fechaFin < fechaInicio) throw new ApiError(400, 'datos_invalidos', 'prm_fecha_fin no puede ser anterior al inicio');
  const articuloId = body.prm_articulo_id ? u.entero(body.prm_articulo_id, 'prm_articulo_id', { min: 1 }) : null;
  if (articuloId && !(await prisma.cafArticulo.findUnique({ where: { id: articuloId } }))) {
    throw noEncontrado('articulo_no_encontrado', 'El artículo no existe');
  }
  return {
    tipo, valor, fechaInicio, fechaFin, articuloId,
    montoMinimoCompra: body.prm_monto_minimo_compra ? u.monto(body.prm_monto_minimo_compra, 'prm_monto_minimo_compra') : null,
    nombre: u.textoRequerido(body.prm_nombre, 'prm_nombre', 120),
    soloClientesFrecuentes: body.prm_solo_clientes_frecuentes === true,
  };
}

async function crearPromocion(usuarioId, body) {
  return mapPromocion(await prisma.cafPromocion.create({ data: { usuarioId, ...(await datosDePromocion(body)) } }));
}

/** Reemplaza los datos de la promoción (PUT). Las ventas ya hechas conservan el descuento que se les aplicó. */
async function editarPromocion(id, body) {
  const existente = await prisma.cafPromocion.findUnique({ where: { id: Number(id) } });
  if (!existente) throw noEncontrado('promocion_no_encontrada', 'La promoción no existe');
  return mapPromocion(await prisma.cafPromocion.update({ where: { id: existente.id }, data: await datosDePromocion(body) }));
}

async function actualizarPromocion(id, body) {
  const existente = await prisma.cafPromocion.findUnique({ where: { id: Number(id) } });
  if (!existente) throw noEncontrado('promocion_no_encontrada', 'La promoción no existe');
  if (typeof body.prm_activo !== 'boolean') throw new ApiError(400, 'datos_invalidos', 'prm_activo (booleano) es requerido');
  return mapPromocion(await prisma.cafPromocion.update({ where: { id: existente.id }, data: { activo: body.prm_activo } }));
}

/** Promociones vigentes hoy que aplican al carrito, con el descuento ya calculado. */
async function promocionesVigentes(db, { articuloIds, subtotalCentavos, esClienteFrecuente }) {
  const fecha = hoy();
  const vigentes = await db.cafPromocion.findMany({
    where: { activo: true, fechaInicio: { lte: fecha }, fechaFin: { gte: fecha } },
  });
  return vigentes
    .filter((p) => u.promocionAplica(p, { articuloIds, subtotalCentavos, esClienteFrecuente }))
    .map((p) => ({ promo: p, descuentoCentavos: u.descuentoDePromocion({ tipo: p.tipo, valor: p.valor }, subtotalCentavos) }));
}

async function promocionesAplicables(body) {
  const articuloIds = (Array.isArray(body.articuloIds) ? body.articuloIds : []).map((x) => u.entero(x, 'articuloIds', { min: 1 }));
  const subtotalCentavos = u.aCentavos(u.monto(body.subtotal ?? 0, 'subtotal'));
  const r = await promocionesVigentes(prisma, { articuloIds, subtotalCentavos, esClienteFrecuente: body.hayCliente === true });
  return r.map(({ promo, descuentoCentavos }) => ({
    prm_id: promo.id, prm_nombre: promo.nombre, prm_tipo: promo.tipo, prm_valor: dec(promo.valor),
    descuento_calculado: u.deCentavos(descuentoCentavos),
  }));
}

// ── Ventas ───────────────────────────────────────────────────────────
async function crearVenta(usuarioId, body) {
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) throw new ApiError(400, 'carrito_vacio', 'El carrito está vacío');
  const tipoEntrega = u.enumerado(body.tipoEntrega, u.TIPOS_ENTREGA, 'tipoEntrega');
  const metodoPago = u.enumerado(body.metodoPago, u.METODOS_PAGO, 'metodoPago');
  const numeroMesa = tipoEntrega === 'mesa' ? u.textoRequerido(body.numeroMesa, 'numeroMesa', 10) : null;
  const clienteId = body.clienteId ? u.entero(body.clienteId, 'clienteId', { min: 1 }) : null;

  // Une líneas repetidas del mismo artículo.
  const cantidades = new Map();
  for (const it of items) {
    const id = u.entero(it.articuloId, 'articuloId', { min: 1 });
    const cant = u.entero(it.cantidad, 'cantidad', { min: 1, max: 1000 });
    cantidades.set(id, (cantidades.get(id) ?? 0) + cant);
  }

  const turno = await prisma.cafCaja.findFirst({ where: { usuarioId, estado: 'abierta' } });
  if (!turno) throw conflicto('sin_turno', 'Debes abrir tu turno de caja antes de vender');

  return prisma.$transaction(async (tx) => {
    if (clienteId && !(await tx.cafCliente.findUnique({ where: { id: clienteId } }))) {
      throw noEncontrado('cliente_no_encontrado', 'El cliente no existe');
    }
    const articulos = await tx.cafArticulo.findMany({ where: { id: { in: [...cantidades.keys()] } } });
    if (articulos.length !== cantidades.size) throw noEncontrado('articulo_no_encontrado', 'Algún producto ya no existe');

    let subtotal = 0;
    const lineas = articulos.map((a) => {
      if (!a.activo) throw conflicto('articulo_inactivo', `Producto no disponible: ${a.nombre}`);
      const cant = cantidades.get(a.id);
      const sub = u.aCentavos(a.precio) * cant;
      subtotal += sub;
      return { a, cant, sub };
    });

    // Promoción: se recalcula en el servidor; si ya no es válida se ignora (como en el PHP).
    let descuento = 0;
    let promocionId = null;
    if (body.promocionId) {
      const vigentes = await promocionesVigentes(tx, { articuloIds: [...cantidades.keys()], subtotalCentavos: subtotal, esClienteFrecuente: !!clienteId });
      const elegida = vigentes.find((v) => v.promo.id === Number(body.promocionId));
      if (elegida) { promocionId = elegida.promo.id; descuento = elegida.descuentoCentavos; }
    }
    const total = subtotal - descuento;

    const venta = await tx.cafVenta.create({
      data: {
        clienteId, usuarioId, cajaId: turno.id, promocionId, tipoEntrega, numeroMesa, metodoPago,
        subtotal: u.deCentavos(subtotal), descuento: u.deCentavos(descuento), total: u.deCentavos(total),
        estado: 'pendiente',
        detalles: {
          create: lineas.map((l) => ({
            articuloId: l.a.id, cantidad: l.cant,
            precioUnitario: u.deCentavos(u.aCentavos(l.a.precio)), subtotal: u.deCentavos(l.sub),
          })),
        },
      },
      include: { detalles: { include: { articulo: { select: { nombre: true } } } } },
    });

    const stockBajo = [];
    for (const l of lineas) {
      // Descuento atómico: solo si hay stock suficiente en este instante.
      const { count } = await tx.cafArticulo.updateMany({ where: { id: l.a.id, stock: { gte: l.cant } }, data: { stock: { decrement: l.cant } } });
      if (count === 0) throw conflicto('stock_insuficiente', `Stock insuficiente de ${l.a.nombre}`);
      await tx.cafMovimiento.create({ data: { articuloId: l.a.id, usuarioId, tipo: 'venta', cantidad: l.cant, motivo: `Venta #${venta.id}` } });
      if (l.a.stock - l.cant <= l.a.stockMinimo) stockBajo.push(l.a.nombre);
    }

    if (clienteId) {
      const puntos = u.puntosPorCompra(total);
      if (puntos > 0) await tx.cafCliente.update({ where: { id: clienteId }, data: { puntos: { increment: puntos } } });
    }

    await tx.cafNotificacion.create({ data: { rolDestino: u.ROL_COCINA, tipo: 'pedido_nuevo', mensaje: `Nuevo pedido #${venta.id} listo para preparar` } });
    if (stockBajo.length > 0) {
      // Una alerta por artículo y rol mientras siga sin leerse: sin esto, cada venta de un
      // artículo en el mínimo agregaría otra notificación idéntica.
      const sinLeer = await tx.cafNotificacion.findMany({ where: { tipo: 'stock_bajo', leida: false } });
      const yaAvisado = new Set(sinLeer.map((n) => `${n.rolDestino}|${n.mensaje}`));
      const nuevas = stockBajo
        .flatMap((n) => [u.ROL_ADMIN, u.ROL_COCINA].map((rol) => ({ rolDestino: rol, tipo: 'stock_bajo', mensaje: `Stock bajo: ${n}` })))
        .filter((n) => !yaAvisado.has(`${n.rolDestino}|${n.mensaje}`));
      if (nuevas.length > 0) await tx.cafNotificacion.createMany({ data: nuevas });
    }
    return mapVenta(venta);
  });
}

async function cambiarEstadoVenta(usuarioId, rolCodigo, ventaId, body) {
  const nuevo = body.estado;
  if (!Object.keys(u.TRANSICIONES).includes(nuevo)) throw new ApiError(400, 'datos_invalidos', 'estado no es válido');

  return prisma.$transaction(async (tx) => {
    const venta = await tx.cafVenta.findUnique({ where: { id: Number(ventaId) }, include: { detalles: true } });
    if (!venta) throw noEncontrado('venta_no_encontrada', 'La venta no existe');
    if (!u.transicionValida(venta.estado, nuevo)) {
      throw conflicto('transicion_invalida', `No se puede pasar de «${venta.estado}» a «${nuevo}»`);
    }

    // Cambio condicionado al estado leído: dos peticiones simultáneas no devuelven el stock dos veces.
    const { count } = await tx.cafVenta.updateMany({ where: { id: venta.id, estado: venta.estado }, data: { estado: nuevo } });
    if (count === 0) throw conflicto('venta_modificada', 'La venta cambió de estado; recarga e intenta de nuevo');

    if (nuevo === 'cancelado') {
      for (const d of venta.detalles) {
        await tx.cafArticulo.update({ where: { id: d.articuloId }, data: { stock: { increment: d.cantidad } } });
        await tx.cafMovimiento.create({ data: { articuloId: d.articuloId, usuarioId, tipo: 'devolucion', cantidad: d.cantidad, motivo: `Cancelación venta #${venta.id}` } });
      }
      if (venta.clienteId) {
        const puntos = u.puntosPorCompra(u.aCentavos(venta.total));
        const cli = await tx.cafCliente.findUnique({ where: { id: venta.clienteId } });
        if (cli && puntos > 0) {
          await tx.cafCliente.update({ where: { id: cli.id }, data: { puntos: Math.max(0, cli.puntos - puntos) } });
        }
      }
    }
    // Avisos al otro lado del mostrador. Quien hace el cambio no se notifica a sí mismo.
    const donde = venta.tipoEntrega === 'mesa' ? `mesa ${venta.numeroMesa}` : 'para llevar';
    if (nuevo === 'entregado') {
      await tx.cafNotificacion.create({ data: { rolDestino: u.ROL_CAJERO, tipo: 'pedido_listo', mensaje: `Pedido #${venta.id} entregado por cocina (${donde})` } });
    } else if (nuevo === 'cancelado') {
      const destinos = [u.ROL_CAJERO, u.ROL_COCINA].filter((r) => r !== rolCodigo);
      await tx.cafNotificacion.createMany({ data: destinos.map((rol) => ({ rolDestino: rol, tipo: 'pedido_cancelado', mensaje: `Pedido #${venta.id} cancelado (${donde})` })) });
    }
    return mapVenta(await tx.cafVenta.findUnique({ where: { id: venta.id }, include: { detalles: { include: { articulo: { select: { nombre: true } } } } } }));
  });
}

/** Cola de cocina: pedidos pendientes o en preparación, los más antiguos primero. */
async function listarPendientes() {
  const r = await prisma.cafVenta.findMany({
    where: { estado: { in: ['pendiente', 'en_preparacion'] } },
    orderBy: { fecha: 'asc' },
    include: { detalles: { include: { articulo: { select: { nombre: true } } } } },
  });
  return r.map(mapVenta);
}

// ── Reportes ─────────────────────────────────────────────────────────
async function reporteVentas({ desde, hasta }) {
  const { inicio, fin } = u.rangoDias(desde, hasta);
  const ventas = await prisma.cafVenta.findMany({
    where: { estado: { not: 'cancelado' }, fecha: { gte: inicio, lte: fin } },
    include: { detalles: { include: { articulo: { select: { nombre: true } } } } },
  });
  return { desde, hasta, ...u.agruparVentas(ventas) };
}

async function articulosStockBajo() {
  // Prisma no compara dos columnas entre sí: se filtra en memoria (catálogo pequeño).
  const r = await prisma.cafArticulo.findMany({ where: { activo: true } });
  return r.filter((a) => a.stock <= a.stockMinimo).map(mapArticulo);
}

// ── Notificaciones (por código de rol del usuario autenticado) ───────
async function listarNotificaciones(rolCodigo, { soloNoLeidas = true } = {}) {
  const r = await prisma.cafNotificacion.findMany({
    where: { rolDestino: rolCodigo, ...(soloNoLeidas ? { leida: false } : {}) },
    orderBy: { fecha: 'desc' }, take: 50,
  });
  return r.map((n) => ({ ntc_id: n.id, ntc_tipo: n.tipo, ntc_mensaje: n.mensaje, ntc_leida: n.leida, ntc_fecha: n.fecha }));
}

async function contarNotificaciones(rolCodigo) {
  return { no_leidas: await prisma.cafNotificacion.count({ where: { rolDestino: rolCodigo, leida: false } }) };
}

async function marcarNotificacionLeida(rolCodigo, id) {
  const nid = u.entero(id, 'id', { min: 1 });
  // El filtro por rol impide marcar notificaciones de otro rol aunque se adivine el id.
  const { count } = await prisma.cafNotificacion.updateMany({ where: { id: nid, rolDestino: rolCodigo }, data: { leida: true } });
  if (count === 0) throw noEncontrado('notificacion_no_encontrada', 'La notificación no existe');
  return { marcadas: count };
}

async function marcarNotificacionesLeidas(rolCodigo) {
  const { count } = await prisma.cafNotificacion.updateMany({ where: { rolDestino: rolCodigo, leida: false }, data: { leida: true } });
  // Limpieza oportunista: las ya leídas con más de 30 días no sirven para nada y la tabla no crece sin fin.
  const limite = new Date(Date.now() - DIAS_RETENCION_NOTIFICACIONES * 86400000);
  await prisma.cafNotificacion.deleteMany({ where: { leida: true, fecha: { lt: limite } } });
  return { marcadas: count };
}

module.exports = {
  listarCategorias, crearCategoria, actualizarCategoria,
  listarArticulos, crearArticulo, actualizarArticulo, ajustarStock, listarMovimientos,
  subirImagenArticulo, quitarImagenArticulo, rutaImagenArticulo,
  buscarClientes, crearCliente, actualizarCliente,
  turnoActivo, abrirCaja, resumenTurnoActivo, cerrarCaja, historialCajas,
  listarPromociones, crearPromocion, editarPromocion, actualizarPromocion, promocionesAplicables,
  crearVenta, cambiarEstadoVenta, listarPendientes,
  reporteVentas, articulosStockBajo,
  listarNotificaciones, contarNotificaciones, marcarNotificacionLeida, marcarNotificacionesLeidas,
};
