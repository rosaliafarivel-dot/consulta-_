// Utilidades compartidas del dominio «cafetería»: catálogos, roles y reglas puras.
// Sin dependencias de Prisma para poder probarlas aisladas (ver cafeteria.test.js).
const ApiError = require('./api-error');

// Roles que pueden operar. `cajero_cafeteria` y `cocina_cafeteria` se crean con
// scripts/instalar-cafeteria.js (equivalen a los roles cajero/cocina del PHP).
const ROL_ADMIN = 'admin';
const ROL_CAJERO = 'cajero_cafeteria';
const ROL_COCINA = 'cocina_cafeteria';
const ROLES_VENTA = [ROL_ADMIN, ROL_CAJERO];
const ROLES_COCINA = [ROL_ADMIN, ROL_COCINA];
const ROLES_VENTA_O_COCINA = [ROL_ADMIN, ROL_CAJERO, ROL_COCINA];
const ROLES_GESTION = [ROL_ADMIN];

const TIPOS_ENTREGA = ['mesa', 'para_llevar'];
const METODOS_PAGO = ['efectivo', 'tarjeta', 'transferencia'];
const TIPOS_PROMOCION = ['porcentaje', 'monto_fijo'];
const TIPOS_AJUSTE = ['entrada', 'salida', 'ajuste'];

// 1 punto por cada 10 Bs de la venta (Cliente::BS_POR_PUNTO del PHP).
const BS_POR_PUNTO = 10;

// El PHP aceptaba cualquier cambio de estado; aquí solo avanza en orden y se puede
// cancelar mientras no esté entregada.
const TRANSICIONES = {
  pendiente: ['en_preparacion', 'cancelado'],
  en_preparacion: ['entregado', 'cancelado'],
  entregado: [],
  cancelado: [],
};

const invalido = (mensaje, code = 'datos_invalidos') => new ApiError(400, code, mensaje);

/** Valor decimal (string/number/Prisma.Decimal) -> centavos enteros, sin errores de coma flotante. */
function aCentavos(valor) {
  return Math.round(Number(valor) * 100);
}

/** Centavos -> string con 2 decimales, apto para columnas DECIMAL(10,2). */
function deCentavos(centavos) {
  return (centavos / 100).toFixed(2);
}

/** Monto >= 0 con máximo 2 decimales (acepta coma decimal). */
function monto(valor, campo, { permitirCero = true } = {}) {
  const t = String(valor ?? '').trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw invalido(`${campo} no es un monto válido (máximo 2 decimales)`);
  const n = Number(t);
  if (!permitirCero && n === 0) throw invalido(`${campo} debe ser mayor que cero`);
  if (n > 99999999) throw invalido(`${campo} es demasiado grande`);
  return n;
}

/** Entero no negativo (o >= min). */
function entero(valor, campo, { min = 0, max = 1000000 } = {}) {
  const t = String(valor ?? '').trim();
  if (!/^-?\d+$/.test(t)) throw invalido(`${campo} no es un número entero válido`);
  const n = Number(t);
  if (n < min || n > max) throw invalido(`${campo} debe estar entre ${min} y ${max}`);
  return n;
}

function textoRequerido(valor, campo, max = 255) {
  const t = String(valor ?? '').trim();
  if (!t) throw invalido(`${campo} es requerido`);
  if (t.length > max) throw invalido(`${campo} no puede superar ${max} caracteres`);
  return t;
}

function textoOpcional(valor, campo, max = 255) {
  const t = String(valor ?? '').trim();
  if (!t) return null;
  if (t.length > max) throw invalido(`${campo} no puede superar ${max} caracteres`);
  return t;
}

function enumerado(valor, permitidos, campo) {
  if (!permitidos.includes(valor)) throw invalido(`${campo} debe ser uno de: ${permitidos.join(', ')}`);
  return valor;
}

/** AAAA-MM-DD válida -> Date a medianoche UTC (columnas @db.Date). */
function fechaDia(valor, campo) {
  const t = String(valor ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw invalido(`${campo} debe tener el formato AAAA-MM-DD`);
  const d = new Date(`${t}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== t) throw invalido(`${campo} no es una fecha válida`);
  return d;
}

/**
 * Descuento en centavos que otorga una promoción sobre un subtotal (en centavos).
 * Nunca supera el subtotal (Promocion::calcularDescuento del PHP).
 */
function descuentoDePromocion({ tipo, valor }, subtotalCentavos) {
  const v = aCentavos(valor);
  const bruto = tipo === 'porcentaje' ? Math.round((subtotalCentavos * v) / 10000) : v;
  return Math.max(0, Math.min(bruto, subtotalCentavos));
}

/** Puntos que gana el cliente por una venta (entero, redondeo hacia abajo). */
function puntosPorCompra(totalCentavos) {
  return Math.floor(totalCentavos / 100 / BS_POR_PUNTO);
}

/** ¿La promoción aplica a este carrito? (reglas de Promocion::aplicables). */
function promocionAplica(promo, { articuloIds, subtotalCentavos, esClienteFrecuente }) {
  if (promo.articuloId != null && !articuloIds.includes(promo.articuloId)) return false;
  if (promo.montoMinimoCompra != null && subtotalCentavos < aCentavos(promo.montoMinimoCompra)) return false;
  if (promo.soloClientesFrecuentes && !esClienteFrecuente) return false;
  return true;
}

function transicionValida(desde, hasta) {
  return (TRANSICIONES[desde] || []).includes(hasta);
}

module.exports = {
  ROL_ADMIN, ROL_CAJERO, ROL_COCINA,
  ROLES_VENTA, ROLES_COCINA, ROLES_VENTA_O_COCINA, ROLES_GESTION,
  TIPOS_ENTREGA, METODOS_PAGO, TIPOS_PROMOCION, TIPOS_AJUSTE, BS_POR_PUNTO, TRANSICIONES,
  aCentavos, deCentavos, monto, entero, textoRequerido, textoOpcional, enumerado, fechaDia,
  descuentoDePromocion, puntosPorCompra, promocionAplica, transicionValida,
};
