// Utilidades compartidas del dominio "vehículos" (vehiculos, conductores,
// asignaciones-vehiculo y salidas-vehiculo): catálogos, roles y validadores.
const ApiError = require('./api-error');

// Roles que pueden escribir en el dominio. La lectura queda abierta a cualquier
// usuario autenticado (auditores, gerencia, etc.). `transporte` = "Encargado de
// Transporte" del sistema PHP original.
const ROLES_GESTION = ['admin', 'transporte'];

const TIPOS_VEHICULO = ['ambulancia', 'automovil', 'camioneta', 'motocicleta', 'furgon', 'otro'];
const ESTADOS_VEHICULO = ['disponible', 'asignado', 'en_mantenimiento', 'fuera_de_servicio'];
// 'asignado' no se fija a mano: lo controla el módulo de asignaciones.
const ESTADOS_VEHICULO_MANUALES = ['disponible', 'en_mantenimiento', 'fuera_de_servicio'];
const CATEGORIAS_LICENCIA = ['A', 'B', 'C', 'M'];

const invalido = (mensaje, code = 'datos_invalidos') => new ApiError(400, code, mensaje);
const noEncontrado = (code, mensaje) => new ApiError(404, code, mensaje);
const conflicto = (code, mensaje) => new ApiError(409, code, mensaje);

/** Texto recortado; null/undefined -> ''. */
function texto(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).trim();
}

function textoOpcional(valor) {
  const t = texto(valor);
  return t === '' ? null : t;
}

function textoRequerido(valor, etiqueta) {
  const t = texto(valor);
  if (t === '') throw invalido(`${etiqueta} es requerido`);
  return t;
}

/** Entero >= min. Acepta number o string numérico ("45000"). */
function entero(valor, etiqueta, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const t = texto(valor);
  if (!/^\d+$/.test(t)) throw invalido(`${etiqueta} no es válido`);
  const n = Number(t);
  if (n < min || n > max) throw invalido(`${etiqueta} debe estar entre ${min} y ${max}`);
  return n;
}

function decimalNoNegativo(valor, etiqueta) {
  const t = texto(valor).replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) throw invalido(`${etiqueta} no es válido (máximo 2 decimales)`);
  return Number(t);
}

/** 'YYYY-MM-DD' (o Date) -> Date a medianoche UTC, apto para columnas @db.Date. */
function fechaDia(valor, etiqueta) {
  const t = valor instanceof Date ? aISODia(valor) : texto(valor);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) throw invalido(`${etiqueta} debe tener el formato AAAA-MM-DD`);
  const fecha = new Date(`${t}T00:00:00.000Z`);
  if (Number.isNaN(fecha.getTime()) || aISODia(fecha) !== t) throw invalido(`${etiqueta} no es una fecha válida`);
  return fecha;
}

/** Date | 'YYYY-MM-DD...' -> 'YYYY-MM-DD' (o null). */
function aISODia(fecha) {
  if (!fecha) return null;
  if (typeof fecha === 'string') return fecha.slice(0, 10);
  return fecha.toISOString().slice(0, 10);
}

function aISO(fecha) {
  return fecha ? new Date(fecha).toISOString() : null;
}

/** Día de hoy (hora local del servidor) como 'YYYY-MM-DD'. */
function hoyISO(ahora = new Date()) {
  const y = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, '0');
  const d = String(ahora.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Suma días a un 'YYYY-MM-DD' y devuelve 'YYYY-MM-DD' (aritmética en UTC, sin saltos de horario). */
function sumarDias(iso, dias) {
  const f = new Date(`${iso}T00:00:00.000Z`);
  f.setUTCDate(f.getUTCDate() + dias);
  return aISODia(f);
}

/** 45000 -> "45.000" (separador de miles como en el sistema original). */
function formatoKm(n) {
  return String(Math.trunc(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

const idEntero = (valor, etiqueta = 'id') => {
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) throw invalido(`${etiqueta} no es válido`);
  return n;
};

module.exports = {
  ROLES_GESTION,
  TIPOS_VEHICULO,
  ESTADOS_VEHICULO,
  ESTADOS_VEHICULO_MANUALES,
  CATEGORIAS_LICENCIA,
  invalido,
  noEncontrado,
  conflicto,
  texto,
  textoOpcional,
  textoRequerido,
  entero,
  decimalNoNegativo,
  fechaDia,
  aISODia,
  aISO,
  hoyISO,
  sumarDias,
  formatoKm,
  idEntero,
};
