const ApiError = require('../../utils/api-error');

const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Estados del movimiento mensual (sin enums de Prisma: String + constante).
const ESTADOS = { BORRADOR: 'borrador', ENVIADO: 'enviado', VALIDADO: 'validado', RECHAZADO: 'rechazado' };
// Un movimiento devuelto por rechazo se edita igual que un borrador.
const ESTADOS_EDITABLES = [ESTADOS.BORRADOR, ESTADOS.RECHAZADO];
// "Enviado" para el dashboard y los jobs incluye lo ya validado.
const ESTADOS_ENVIADOS = [ESTADOS.ENVIADO, ESTADOS.VALIDADO];

const nombreMes = (mes) => MESES_ES[mes - 1] ?? '';
const nombreMesCapitalizado = (mes) => {
  const n = nombreMes(mes);
  return n.charAt(0).toUpperCase() + n.slice(1);
};

// Las cantidades del Kardex tienen 2 decimales. Se opera en centésimas
// enteras para no arrastrar errores de coma flotante (0.1 + 0.2).
const aCentesimas = (valor) => Math.round(Number(valor) * 100);
const deCentesimas = (c) => c / 100;
const aNumero = (decimal) => (decimal === null || decimal === undefined ? 0 : Number(decimal));

/** Número >= 0 (acepta number o string numérico). `undefined`/`null` cuentan como 0. Devuelve null si es inválido. */
function numeroNoNegativo(raw) {
  if (raw === undefined || raw === null) return 0;
  if (typeof raw === 'string') {
    const t = raw.trim();
    if (t === '' || Number.isNaN(Number(t))) return null;
    raw = t;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function periodoAnterior(mes, anio) {
  return mes === 1 ? { mes: 12, anio: anio - 1 } : { mes: mes - 1, anio };
}

/** Mes/año válidos con los mismos rangos y valores por defecto que Farmadoc (mes 1-12, año 2020-2100). */
function normalizarPeriodo({ mes, anio }, hoy = new Date()) {
  let m = Number(mes);
  let a = Number(anio);
  if (!Number.isInteger(m) || m < 1 || m > 12) m = hoy.getMonth() + 1;
  if (!Number.isInteger(a) || a < 2020 || a > 2100) a = hoy.getFullYear();
  return { mes: m, anio: a };
}

/** El período cierra el último día calendario del mes; "pasó el cierre" es estrictamente posterior a ese día. */
function yaPasoElCierre(mes, anio, hoy = new Date()) {
  const ultimoDia = new Date(anio, mes, 0).getDate();
  const cierre = new Date(anio, mes - 1, ultimoDia);
  const hoySinHora = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return hoySinHora > cierre;
}

/** Regla HU5.1: enviado/validado cuentan como enviado; el resto es pendiente o atrasado según el cierre. */
function clasificarEstadoSucursal(estadoMovimiento, pasoElCierre) {
  if (ESTADOS_ENVIADOS.includes(estadoMovimiento)) return 'enviado';
  return pasoElCierre ? 'atrasado' : 'pendiente';
}

const esDuplicado = (err) => err && err.code === 'P2002';

function textoObligatorio(valor) {
  return typeof valor === 'string' ? valor.trim() : '';
}

function idPositivo(valor, mensaje) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, 'datos_invalidos', mensaje);
  return n;
}

const fechaHora = (d) => (d ? d.toISOString() : null);

module.exports = {
  MESES_ES, ESTADOS, ESTADOS_EDITABLES, ESTADOS_ENVIADOS,
  nombreMes, nombreMesCapitalizado,
  aCentesimas, deCentesimas, aNumero, numeroNoNegativo,
  periodoAnterior, normalizarPeriodo, yaPasoElCierre, clasificarEstadoSucursal,
  esDuplicado, textoObligatorio, idPositivo, fechaHora,
};
