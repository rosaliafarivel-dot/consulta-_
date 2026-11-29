const path = require('path');

/**
 * Reglas puras del módulo Inventario Institucional (portado del PHP «inventario-cajasalud»).
 * Sin acceso a la base: se prueban en inventario-institucional.test.js.
 */

// ── Roles (códigos de la tabla `roles`; los crea scripts/instalar-inventario-institucional.js) ──
const ROL_ADMIN = 'admin';
const ROL_ENCARGADO = 'encargado_inventario';
const ROL_AUXILIAR = 'auxiliar_inventario';
const ROL_CONSULTA = 'consulta_inventario';
/** Registran ingresos, salidas y cierres (equivale a almacen / auxiliar / admin del PHP). */
const ROLES_ESCRITURA = [ROL_ADMIN, ROL_ENCARGADO, ROL_AUXILIAR];
/** Consultan inventario, kardex y reportes (suma al «invitado» del PHP). */
const ROLES_LECTURA = [...ROLES_ESCRITURA, ROL_CONSULTA];
/** Anulan salidas y dan de baja stock: más sensibles que registrar un ingreso o una salida. */
const ROLES_SUPERVISION = [ROL_ADMIN, ROL_ENCARGADO];

// «apertura» solo existe en datos migrados (carga inicial del stock real): se muestra, pero no se ofrece al registrar.
// «reembolso»: reposición de material por otra unidad o regional; en el cierre cuenta como ingreso no transferencia.
// Reembolso tiene un flujo separado y documental: no debe crear stock en notas de ingreso comunes.
const TIPOS_INGRESO = ['compra_local', 'transferencia', 'transferencia_regional', 'donacion', 'devolucion', 'otro'];
/** Bajas y ajustes que disminuyen stock (un sobrante se registra como ingreso «otro»). */
const TIPOS_AJUSTE = ['VENCIMIENTO', 'MERMA', 'DANO', 'CONTEO'];
const TIPO_APERTURA = 'apertura';
const TIPOS_TRANSFERENCIA = ['transferencia', 'transferencia_regional'];
const REGIONALES = ['Chuquisaca', 'La Paz', 'Cochabamba', 'Oruro', 'Potosí', 'Tarija', 'Santa Cruz', 'Beni', 'Pando'];
const ALMACEN_DEFECTO = 'REGIONAL LA PAZ';
const AUTORIZADO_POR_DEFECTO = 'CAJA NACIONAL DE CAMINOS';
const DIAS_ALERTA_VENCIMIENTO = 90;

const CLASIFICACION = require(path.join(__dirname, '../modules/inventario-institucional/data/clasificacion.json'));

const sinAcentos = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const normalizar = (t) => sinAcentos(t).toUpperCase().replace(/\s+/g, ' ').trim();
const redondear = (n, d = 2) => Math.round((Number(n) + Number.EPSILON) * 10 ** d) / 10 ** d;

/** Nombre mostrado: «Nombre concentración», sin repetir la concentración si ya está en el nombre. */
function nombreProducto(nombre, concentracion) {
  const n = String(nombre ?? '').trim();
  const c = String(concentracion ?? '').trim();
  if (!c) return n;
  return normalizar(n).includes(normalizar(c)) ? n : `${n} ${c}`;
}

/** NORMAL | STOCK_BAJO | SIN_STOCK según existencia y mínimo. */
function estadoStock(stockTotal, stockMinimo) {
  if (stockTotal <= 0) return 'SIN_STOCK';
  if (stockMinimo > 0 && stockTotal <= stockMinimo) return 'STOCK_BAJO';
  return 'NORMAL';
}

/**
 * Estado de stock con mínimos por almacén. Sin fila específica rige el mínimo general del producto.
 *  - Vista de un almacén: stock de ese almacén contra su mínimo (específico o general).
 *  - Vista «todos»: si hay mínimos específicos, es STOCK_BAJO cuando CUALQUIER almacén con mínimo está en o bajo él;
 *    si no hay, el total contra el mínimo general.
 * @param especificos [{ almacenId, minimo }]; stockPorAlmacen Map(almacenId → cantidad)
 */
function evaluarStock({ total, stockPorAlmacen, minimoGeneral, especificos, almacenFiltrado }) {
  if (almacenFiltrado) {
    const esp = especificos.find((e) => e.almacenId === almacenFiltrado);
    const minimo = esp ? esp.minimo : minimoGeneral;
    return { estado: estadoStock(total, minimo), minimo, especifico: Boolean(esp) };
  }
  if (!especificos.length) return { estado: estadoStock(total, minimoGeneral), minimo: minimoGeneral, especifico: false };
  if (total <= 0) return { estado: 'SIN_STOCK', minimo: minimoGeneral, especifico: true };
  const bajo = especificos.some((e) => e.minimo > 0 && (stockPorAlmacen.get(e.almacenId) ?? 0) <= e.minimo);
  return { estado: bajo ? 'STOCK_BAJO' : 'NORMAL', minimo: minimoGeneral, especifico: true };
}

/** VENCIDO | PROXIMO (≤ 90 días) | VIGENTE | SIN_VENCIMIENTO. `hoy` y `fecha` son 'YYYY-MM-DD'. */
function estadoVencimiento(fecha, hoy) {
  if (!fecha) return 'SIN_VENCIMIENTO';
  if (fecha < hoy) return 'VENCIDO';
  const limite = new Date(`${hoy}T00:00:00Z`);
  limite.setUTCDate(limite.getUTCDate() + DIAS_ALERTA_VENCIMIENTO);
  return fecha <= limite.toISOString().slice(0, 10) ? 'PROXIMO' : 'VIGENTE';
}

const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

/** Hoy en Bolivia como 'YYYY-MM-DD'. */
const hoyBolivia = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });

/** 'YYYY-MM' → { periodo, desde, hasta } (strings 'YYYY-MM-DD'); null si no es válido. */
function rangoPeriodo(ym) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym ?? ''));
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return null;
  const y = Number(m[1]); const mes = Number(m[2]);
  const ultimo = new Date(Date.UTC(y, mes, 0)).getUTCDate();
  const p = `${m[1]}-${m[2]}`;
  return { periodo: `${p}-01`, desde: `${p}-01`, hasta: `${p}-${String(ultimo).padStart(2, '0')}` };
}

/** Periodo inmediatamente anterior ('YYYY-MM-01'). */
function periodoAnterior(periodoIso) {
  const d = new Date(`${periodoIso}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 10);
}

// ── Monto en letras (nota de ingreso/salida): «UN MIL DOSCIENTOS … BOLIVIANOS CON 05/100» ──
const UNIDADES = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece',
  'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte'];
const DECENAS = { 3: 'treinta', 4: 'cuarenta', 5: 'cincuenta', 6: 'sesenta', 7: 'setenta', 8: 'ochenta', 9: 'noventa' };
const CENTENAS = { 1: 'ciento', 2: 'doscientos', 3: 'trescientos', 4: 'cuatrocientos', 5: 'quinientos', 6: 'seiscientos',
  7: 'setecientos', 8: 'ochocientos', 9: 'novecientos' };

function numeroEnLetras(n) {
  if (n <= 20) return UNIDADES[n];
  if (n < 30) return `veinti${UNIDADES[n - 20]}`;
  if (n < 100) return DECENAS[Math.floor(n / 10)] + (n % 10 ? ` y ${UNIDADES[n % 10]}` : '');
  if (n === 100) return 'cien';
  if (n < 1000) return CENTENAS[Math.floor(n / 100)] + (n % 100 ? ` ${numeroEnLetras(n % 100)}` : '');
  if (n < 1000000) {
    const miles = Math.floor(n / 1000);
    const prefijo = miles === 1 ? 'mil' : `${numeroEnLetras(miles)} mil`;
    return prefijo + (n % 1000 ? ` ${numeroEnLetras(n % 1000)}` : '');
  }
  if (n < 1000000000000) {
    const mill = Math.floor(n / 1000000);
    const prefijo = mill === 1 ? 'un millón' : `${numeroEnLetras(mill)} millones`;
    return prefijo + (n % 1000000 ? ` ${numeroEnLetras(n % 1000000)}` : '');
  }
  return String(n);
}

function montoEnLetras(monto) {
  const total = Math.round((Number(monto) || 0) * 100);
  const enteros = Math.floor(total / 100);
  const centavos = total % 100;
  // «uno» / «veintiuno» antes de «mil», «millones» o «bolivianos» se dicen «un» / «veintiún».
  const texto = numeroEnLetras(enteros).replace(/veintiuno(?= mil|$)/g, 'veintiún').replace(/\buno(?= mil|$)/g, 'un');
  return `${texto} BOLIVIANOS CON ${String(centavos).padStart(2, '0')}/100`.toUpperCase();
}

// ── Clasificación institucional (20 grupos) para el resumen del cierre mensual ──
const GRUPOS = CLASIFICACION.grupos;
const normalizarCodigo = (c) => String(c ?? '').trim().toUpperCase().replace(/\.0$/, '');

function clasificar(codigo, grupoProducto) {
  const cod = normalizarCodigo(codigo);
  if (cod && CLASIFICACION.por_codigo[cod]) return { ...CLASIFICACION.por_codigo[cod], clasificado: true };
  const origen = normalizar(grupoProducto);
  if (origen) {
    const g = GRUPOS.find((x) => normalizar(x) === origen);
    if (g) return { grupo: g, subgrupo: null, clasificado: true };
    const sg = CLASIFICACION.subgrupos_laboratorio.find((x) => normalizar(x) === origen);
    if (sg) return { grupo: 'MATERIAL DE LABORATORIO Y REACTIVOS', subgrupo: sg, clasificado: true };
  }
  return { grupo: 'OTROS MATERIALES Y SUMINISTROS', subgrupo: null, clasificado: false };
}

const CAMPOS_IMPORTE = ['saldo_anterior_importe', 'transferencia_importe', 'compra_local_importe',
  'total_ingresos_importe', 'egreso_importe', 'saldo_mes_importe'];

/** Suma los importes por grupo institucional, en el orden oficial; lo no clasificado queda al final. */
function resumenGrupos(detalles) {
  const out = new Map();
  for (const d of detalles) {
    const { grupo } = clasificar(d.codigo, d.grupo_producto);
    if (!out.has(grupo)) out.set(grupo, { grupo, ...Object.fromEntries(CAMPOS_IMPORTE.map((k) => [k, 0])) });
    const fila = out.get(grupo);
    for (const k of CAMPOS_IMPORTE) fila[k] += Number(d[k]) || 0;
  }
  const orden = new Map(GRUPOS.map((g, i) => [g, i]));
  return [...out.values()]
    .map((f) => ({ ...f, ...Object.fromEntries(CAMPOS_IMPORTE.map((k) => [k, redondear(f[k])])) }))
    .sort((a, b) => (orden.get(a.grupo) ?? 1e9) - (orden.get(b.grupo) ?? 1e9) || a.grupo.localeCompare(b.grupo));
}

/**
 * Calcula el movimiento del mes de UN producto. Reglas del PHP:
 *  - saldo anterior = saldo final del cierre previo si existe; si no, se reconstruye con los
 *    movimientos anteriores al mes (ingresos − salidas, valorados al precio del lote);
 *  - ingresos del mes: transferencias vs. compras locales/otros;
 *  - egresos del mes: salidas ACTIVAS valoradas al precio del lote;
 *  - el saldo final nunca baja de 0 (protege contra datos históricos incompletos).
 * @param lotes  [{ id, fecha (ingreso), tipo, cantidad, importe, precio }]
 * @param salidas [{ loteId, fecha, cantidad }]
 */
function calcularProducto({ lotes, salidas, desde, hasta, saldoPrevio }) {
  const precioLote = new Map(lotes.map((l) => [l.id, l.precio]));
  let saq = 0; let sai = 0;
  if (saldoPrevio) { saq = saldoPrevio.cantidad; sai = saldoPrevio.importe; } else {
    for (const l of lotes) {
      const apertura = l.tipo === TIPO_APERTURA;
      if (!l.virtual && l.fecha && (l.fecha < desde || (apertura && l.fecha <= hasta))) { saq += l.cantidad; sai += l.importe; }
    }
    for (const s of salidas) if (!s.virtual && s.fecha && s.fecha < desde) { saq -= s.cantidad; sai -= s.cantidad * (s.precio ?? precioLote.get(s.loteId) ?? 0); }
  }
  let trq = 0; let tri = 0; let clq = 0; let cli = 0; let eq = 0; let ei = 0;
  for (const l of lotes) {
    if (l.tipo === TIPO_APERTURA) continue;
    if (!l.fecha || l.fecha < desde || l.fecha > hasta) continue;
    if (TIPOS_TRANSFERENCIA.includes(l.tipo)) { trq += l.cantidad; tri += l.importe; } else { clq += l.cantidad; cli += l.importe; }
  }
  for (const s of salidas) {
    if (!s.fecha || s.fecha < desde || s.fecha > hasta) continue;
    eq += s.cantidad; ei += s.cantidad * (s.precio ?? precioLote.get(s.loteId) ?? 0);
  }
  const tiq = trq + clq; const tii = tri + cli;
  const smq = Math.max(0, saq + tiq - eq); const smi = Math.max(0, sai + tii - ei);
  const p = (i, q) => (q ? redondear(i / q, 6) : 0);
  return {
    saldo_anterior_cantidad: saq, saldo_anterior_precio: p(sai, saq), saldo_anterior_importe: redondear(sai),
    transferencia_cantidad: trq, transferencia_precio: p(tri, trq), transferencia_importe: redondear(tri),
    compra_local_cantidad: clq, compra_local_precio: p(cli, clq), compra_local_importe: redondear(cli),
    total_ingresos_cantidad: tiq, total_ingresos_precio: p(tii, tiq), total_ingresos_importe: redondear(tii),
    egreso_cantidad: eq, egreso_importe: redondear(ei),
    saldo_mes_cantidad: smq, saldo_mes_precio: p(smi, smq), saldo_mes_importe: redondear(smi),
  };
}

module.exports = {
  ROL_ADMIN, ROL_ENCARGADO, ROL_AUXILIAR, ROL_CONSULTA, ROLES_ESCRITURA, ROLES_LECTURA, ROLES_SUPERVISION,
  TIPOS_INGRESO, TIPOS_AJUSTE, TIPO_APERTURA, TIPOS_TRANSFERENCIA, REGIONALES, ALMACEN_DEFECTO, AUTORIZADO_POR_DEFECTO, DIAS_ALERTA_VENCIMIENTO,
  GRUPOS, CAMPOS_IMPORTE, sinAcentos, normalizar, redondear, nombreProducto, estadoStock, evaluarStock, estadoVencimiento, iso, hoyBolivia,
  rangoPeriodo, periodoAnterior, numeroEnLetras, montoEnLetras, clasificar, resumenGrupos, calcularProducto,
};
