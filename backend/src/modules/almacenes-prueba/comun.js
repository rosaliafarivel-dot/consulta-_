const { Prisma } = require('.prisma/integra-app-client');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { sqlDeRegistro } = require('../../middleware/sql-sede');

const DIAS_ALERTA_VENCIMIENTO = 90;
const CERO = new Prisma.Decimal(0);
const OPCIONES_TX = { maxWait: 10000, timeout: 30000 };

const invalido = (mensaje) => new ApiError(400, 'datos_invalidos', mensaje);
const conflicto = (mensaje) => new ApiError(409, 'operacion_no_permitida', mensaje);
const noExiste = (mensaje) => new ApiError(404, 'registro_no_encontrado', mensaje);

const num = (valor) => (valor === null || valor === undefined ? null : Number(valor));
const texto = (valor, maximo = 255) => String(valor ?? '').trim().slice(0, maximo);
const dia = (fecha) => (fecha ? new Date(fecha).toISOString().slice(0, 10) : null);
/** Hoy en Bolivia (UTC-4, sin horario de verano). */
const hoyTexto = () => new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10);
const aFecha = (valor) => new Date(`${valor}T00:00:00.000Z`);
const cantidadTexto = (valor) => String(Number(valor));

function esFecha(valor) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(valor ?? '')) && !Number.isNaN(aFecha(valor).getTime()) && dia(aFecha(valor)) === valor;
}

function leerFecha(valor, mensaje) {
  if (!esFecha(valor)) throw invalido(mensaje);
  return aFecha(valor);
}

function fechaOpcional(valor) {
  return esFecha(valor) ? aFecha(valor) : null;
}

/** Cantidad o importe ≥ 0; admite coma decimal, como el sistema original. */
function leerNumero(valor, etiqueta, decimales = 3) {
  const limpio = String(valor ?? '').trim().replace(',', '.');
  if (!/^\d{1,12}(\.\d+)?$/.test(limpio)) throw invalido(`${etiqueta} debe ser un número válido mayor o igual a cero.`);
  return new Prisma.Decimal(limpio).toDecimalPlaces(decimales);
}

function leerId(valor, mensaje = 'El identificador no es válido.') {
  const id = Number(valor);
  if (!Number.isSafeInteger(id) || id < 1) throw invalido(mensaje);
  return id;
}

/** Sin acentos, espacios ni signos: para comparar códigos y encabezados. */
const normalizar = (valor) => String(valor ?? '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');

// ── Gestiones ────────────────────────────────────────────────────

const ultimaGestion = (db = prisma) => db.alpGestion.findFirst({ orderBy: { anio: 'desc' } });

/** Año pedido si existe; si no se pide ninguno, el más reciente. */
async function resolverGestion(anio, db = prisma) {
  const pedido = Number(anio);
  if (pedido) {
    const encontrada = await db.alpGestion.findFirst({ where: { anio: pedido } });
    if (encontrada) return encontrada.anio;
  }
  const ultima = await ultimaGestion(db);
  if (!ultima) throw new ApiError(409, 'sin_gestion', 'Primero inicia una gestión en la pantalla Gestiones.');
  return ultima.anio;
}

/** Dentro de una transacción mantiene la gestión abierta hasta terminar (un cierre simultáneo espera). */
async function exigirGestionAbierta(db, anio) {
  const gestion = await db.alpGestion.findFirst({ where: { anio } });
  if (gestion && db !== prisma) {
    await sqlDeRegistro(db, 'alpGestion', { id: gestion.id },
      () => db.$queryRaw`SELECT 1 FROM "alp_gestiones" WHERE "alg_id" = ${gestion.id} FOR SHARE`);
  }
  const ultima = await ultimaGestion(db);
  if (!ultima || ultima.anio !== anio || ultima.cerradaEn) {
    throw conflicto(`La gestión ${anio} está cerrada. No se permiten nuevos registros ni cambios.`);
  }
}

/** Serializa los cambios de existencia de un producto. */
const bloquearProducto = (tx, id) => sqlDeRegistro(tx, 'alpProducto', { id },
  () => tx.$queryRaw`SELECT 1 FROM "alp_productos" WHERE "alpr_id" = ${id} FOR UPDATE`);

const auditar = (db, usuario, accion, detalle) => db.alpAuditoria.create({
  data: { usuarioId: usuario.id, usuario: usuario.nombre, accion, detalle: String(detalle).slice(0, 500) },
});

// ── Existencias ──────────────────────────────────────────────────

/** Reparte una salida entre los lotes vigentes, primero el que vence antes. */
function repartirLotes(lotes, cantidad) {
  let falta = new Prisma.Decimal(cantidad);
  const partes = [];
  for (const lote of lotes) {
    if (falta.lte(0)) break;
    const parte = Prisma.Decimal.min(lote.cantidad, falta);
    if (parte.lte(0)) continue;
    partes.push({ loteId: lote.id, cantidad: parte });
    falta = falta.minus(parte);
  }
  return { partes, falta };
}

const lotesVigentes = (tx, productoId) => tx.alpLote.findMany({
  where: { productoId, cantidad: { gt: 0 }, fechaVencimiento: { gte: aFecha(hoyTexto()) } },
  orderBy: [{ fechaVencimiento: 'asc' }, { codigoLote: 'asc' }],
});

/**
 * Registra una salida ya repartida: descuenta los lotes, deja el movimiento con sus lotes y actualiza
 * el saldo. El valor baja en proporción a la cantidad. Requiere el producto bloqueado.
 */
async function registrarSalida(tx, { productoId, gestion, partes, referencia, observacion, destino, proveedor = '', fecha, usuario }) {
  const saldo = await tx.alpExistencia.findFirst({ where: { productoId, gestion } });
  const cantidad = partes.reduce((suma, p) => suma.plus(p.cantidad), CERO);
  if (!saldo || saldo.existencia.lt(cantidad)) {
    throw conflicto(`Existencia insuficiente. Disponible: ${cantidadTexto(saldo?.existencia ?? 0)}.`);
  }
  const despues = saldo.existencia.minus(cantidad);
  for (const parte of partes) {
    await tx.alpLote.update({ where: { id: parte.loteId }, data: { cantidad: { decrement: parte.cantidad } } });
  }
  const movimiento = await tx.alpMovimiento.create({
    data: {
      productoId, gestion, tipo: 'salida', cantidad, saldoAnterior: saldo.existencia, saldoNuevo: despues,
      referencia, observacion, destino, proveedor, fecha, usuarioId: usuario.id, usuario: usuario.nombre,
    },
  });
  for (const parte of partes) {
    await tx.alpMovimientoLote.create({ data: { movimientoId: movimiento.id, loteId: parte.loteId, cantidad: parte.cantidad } });
  }
  await tx.alpExistencia.update({
    where: { id: saldo.id },
    data: { existencia: despues, valor: saldo.existencia.isZero() ? CERO : saldo.valor.times(despues).div(saldo.existencia) },
  });
  return { antes: saldo.existencia, despues, cantidad };
}

module.exports = {
  Prisma, prisma, ApiError, CERO, OPCIONES_TX, DIAS_ALERTA_VENCIMIENTO, invalido, conflicto, noExiste, num, texto, dia, hoyTexto, aFecha,
  cantidadTexto, esFecha, leerFecha, fechaOpcional, leerNumero, leerId, normalizar, ultimaGestion, resolverGestion, exigirGestionAbierta,
  bloquearProducto, auditar, repartirLotes, lotesVigentes, registrarSalida,
};
