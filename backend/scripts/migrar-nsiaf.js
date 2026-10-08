#!/usr/bin/env node
/**
 * Migra a INTEGRA los datos del módulo PHP/MySQL «nsiaf» (almacén médico) leyendo su dump SQL.
 *
 *   node scripts/migrar-nsiaf.js <pharmacy.sql> [--aplicar] [--costo auto|unitario|total]
 *                                [--mapa-almacenes '{"1":1,"3":6}']
 *
 * Sin --aplicar solo muestra el plan (no escribe nada). Es idempotente: un lote que ya existe
 * (mismo almacén + medicamento + código de lote) se omite, así que se puede repetir sin duplicar.
 *
 * Qué migra:  warehouses → almacenes · suppliers → proveedores · meds → medicamentos (los que no
 *             existan en el catálogo) · purchase (lotes con saldo) → lotes_almacen + saldo inicial en kardex.
 * Qué NO migra: ventas/POS (descartado), clientes, empleados y usuarios (INTEGRA tiene los suyos) ni la
 *             bitácora (INTEGRA audita todo en eventos_trazabilidad). El kardex de INTEGRA arranca con el saldo
 *             actual; el historial de transferencias se migra como documentos.
 * Fuente del stock: igual que inventory-view.php, manda SUM(purchase.remaining_qty); solo si un
 * medicamento no tiene ninguna compra se usa meds.MED_QTY como lote de apertura.
 */
const fs = require('fs');

// ── Lectura del dump ─────────────────────────────────────────────

const ESCAPES = { n: '\n', r: '\r', t: '\t', 0: '\0', b: '\b', Z: '\x1a' };

/** Lee un valor SQL en `t[i]`; devuelve [valor, siguienteIndice]. */
function leerValor(t, i) {
  while (/\s/.test(t[i])) i += 1;
  if (t[i] === "'") {
    let out = '';
    i += 1;
    for (;;) {
      const c = t[i];
      if (c === undefined) throw new Error('Cadena SQL sin cerrar');
      if (c === '\\') { out += ESCAPES[t[i + 1]] ?? t[i + 1]; i += 2; continue; }
      if (c === "'") {
        if (t[i + 1] === "'") { out += "'"; i += 2; continue; }
        return [out, i + 1];
      }
      out += c; i += 1;
    }
  }
  let j = i;
  while (j < t.length && t[j] !== ',' && t[j] !== ')') j += 1;
  const bruto = t.slice(i, j).trim();
  if (/^null$/i.test(bruto)) return [null, j];
  if (/^-?\d+(\.\d+)?$/.test(bruto)) return [Number(bruto), j];
  return [bruto, j];
}

/** Devuelve { tabla: [ {columna: valor} ] } para todos los INSERT ... VALUES del dump. */
function parsearDump(sql) {
  const tablas = {};
  const re = /INSERT\s+INTO\s+`?(\w+)`?\s*\(([^)]*)\)\s*VALUES\s*/gi;
  let m;
  while ((m = re.exec(sql)) !== null) {
    const tabla = m[1].toLowerCase();
    const columnas = m[2].split(',').map((c) => c.replace(/[`\s]/g, '').toLowerCase());
    let i = re.lastIndex;
    for (;;) {
      while (/\s/.test(sql[i])) i += 1;
      if (sql[i] !== '(') throw new Error(`Se esperaba "(" en la tabla ${tabla}, posición ${i}`);
      i += 1;
      const fila = {};
      for (let k = 0; k < columnas.length; k += 1) {
        const [valor, sig] = leerValor(sql, i);
        fila[columnas[k]] = valor;
        i = sig;
        while (/\s/.test(sql[i])) i += 1;
        if (sql[i] === ',') i += 1;
      }
      if (sql[i] !== ')') throw new Error(`Se esperaba ")" cerrando fila de ${tabla}, posición ${i}`);
      i += 1;
      (tablas[tabla] ??= []).push(fila);
      while (/\s/.test(sql[i])) i += 1;
      if (sql[i] === ',') { i += 1; continue; }
      break; // ';' u otra cosa: fin del INSERT
    }
    re.lastIndex = i;
  }
  return tablas;
}

// ── Plan (función pura: no toca la base) ─────────────────────────────

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const FORMAS = {
  tablet: 'tableta', capsule: 'cápsula', syrup: 'jarabe', injection: 'inyectable', drops: 'gotas',
  cream: 'crema', ointment: 'ungüento', suspension: 'suspensión', powder: 'polvo', solution: 'solución',
};
const TIPOS_ALMACEN = { central: 'central', sucursal: 'sucursal', farmacia: 'farmacia' };
const fechaISO = (v) => (v ? String(v).slice(0, 10) : null);
const dinero = (n) => Math.round(Number(n) * 100) / 100;

/**
 * Empareja cada renglón de transferencia con su lote de origen (por ORDEN: purchase.p_id) y con el lote
 * que la transferencia creó en el destino (fila con p_id = 0 del mismo almacén, medicamento y cantidad,
 * en orden de id). Un mismo lote destino no se usa dos veces.
 */
function emparejarTransferencias(dump) {
  const compras = dump.purchase ?? [];
  const porOrden = new Map(compras.filter((c) => c.p_id > 0).map((c) => [c.p_id, c]));
  const usados = new Set();
  const porItem = new Map();
  const origenDeDestino = new Map();
  for (const t of dump.transfers ?? []) {
    for (const it of (dump.transfer_items ?? []).filter((i) => i.transfer_id === t.id)) {
      const compraOrigen = porOrden.get(it.source_lot_id);
      const compraDestino = compras.find((c) => c.p_id === 0 && !usados.has(c.id)
        && c.warehouse_id === t.to_warehouse_id && c.med_id === it.med_id && c.p_qty === it.quantity);
      if (compraDestino) {
        usados.add(compraDestino.id);
        if (compraOrigen) origenDeDestino.set(compraDestino.id, compraOrigen);
      }
      porItem.set(it.id, { compraOrigen, compraDestino });
    }
  }
  return { porItem, origenDeDestino };
}

const mediana = (xs) => {
  const v = [...xs].sort((a, b) => a - b);
  return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null;
};

/**
 * Costo unitario de cada compra del PHP. Los datos del PHP son contradictorios: el formulario dice
 * «costo unitario», pero el tablero de finanzas SUMA p_cost como gasto de la orden, y en los pedidos reales
 * p_cost / cantidad cae cerca del precio de venta (p. ej. 500 u. a 450 → 0,90 c/u; 200 u. a 1200 → 6,00 c/u),
 * mientras que tomarlo como unitario daría 1000 por unidad de un medicamento que se vende a 1,25.
 *   - 'auto' (por defecto): total si como unitario sería >10× el precio de venta y dividido entre la
 *     cantidad sí es verosímil; unitario en cualquier otro caso.
 *   - los lotes que creó una transferencia (p_id = 0) traen copiado el p_cost de la orden de origen (un total
 *     para otra cantidad), así que NO se interpretan: heredan el costo unitario del lote de origen y, si no se
 *     conoce, la mediana de las compras del mismo medicamento o, en último término, su precio de venta.
 */
function crearCalculadorDeCosto(dump, modo, origenDeDestino, medsPorId) {
  const stats = { total: 0, unitario: 0, inconsistente: 0, heredado: 0, mediana: 0, precioVenta: 0 };
  const cache = new Map();
  const precioDe = (medId) => Number(medsPorId.get(medId)?.med_price ?? 0);

  /** { tipo: 'total'|'unitario'|'inconsistente', valor } de una compra con orden real (p_id > 0). */
  const interpretar = (p) => {
    const precio = precioDe(p.med_id);
    const unitSiTotal = p.p_qty > 0 ? p.p_cost / p.p_qty : p.p_cost;
    if (modo === 'total') return { tipo: 'total', valor: unitSiTotal };
    if (modo === 'unitario') return { tipo: 'unitario', valor: p.p_cost };
    if (!(precio > 0) || p.p_cost <= precio * 10) return { tipo: 'unitario', valor: p.p_cost };
    // como unitario sería >10× el precio de venta: ¿tiene sentido como total?
    if (unitSiTotal <= precio * 10) return { tipo: 'total', valor: unitSiTotal };
    return { tipo: 'inconsistente', valor: null }; // ni como unitario ni como total es verosímil
  };

  const medianaDeCompras = (medId, excluirId) => mediana((dump.purchase ?? [])
    .filter((c) => c.p_id > 0 && c.id !== excluirId && c.med_id === medId && c.p_qty > 0)
    .map(interpretar).filter((x) => x.valor !== null).map((x) => x.valor));

  const respaldo = (p) => {
    const m = medianaDeCompras(p.med_id, p.id);
    if (m !== null) { stats.mediana += 1; return dinero(m); }
    stats.precioVenta += 1;
    return dinero(precioDe(p.med_id));
  };

  const costoDe = (p) => {
    if (cache.has(p.id)) return cache.get(p.id);
    let c;
    if (p.p_id > 0) {
      const r = interpretar(p);
      if (r.tipo === 'inconsistente') { stats.inconsistente += 1; c = respaldo(p); } else { stats[r.tipo] += 1; c = dinero(r.valor); }
    } else if (origenDeDestino.has(p.id)) {
      c = costoDe(origenDeDestino.get(p.id));
      stats.heredado += 1;
    } else {
      c = respaldo(p);
    }
    cache.set(p.id, c);
    return c;
  };
  return { costoDe, stats };
}

/**
 * @param dump      resultado de parsearDump
 * @param catalogo  { almacenes:[{id,codigo}], medicamentos:[{id,codigo,nombreComercial}], proveedores:[{id,nombre}] }
 * @param opciones  { costo: 'auto'|'unitario'|'total', mapaAlmacenes: {phpId: integraId} }
 */
function planificar(dump, catalogo, { costo = 'auto', mapaAlmacenes = {} } = {}) {
  const advertencias = [];
  const warehouses = dump.warehouses ?? [];
  const suppliers = dump.suppliers ?? [];
  const meds = dump.meds ?? [];
  const purchase = dump.purchase ?? [];

  // Almacenes: mapa explícito > mismo código > crear
  const almacenes = warehouses.map((w) => {
    const explicito = mapaAlmacenes[w.id];
    const porCodigo = catalogo.almacenes.find((a) => norm(a.codigo) === norm(w.code));
    const existente = explicito ? catalogo.almacenes.find((a) => a.id === Number(explicito)) : porCodigo;
    if (explicito && !existente) advertencias.push(`--mapa-almacenes: el almacén INTEGRA #${explicito} no existe (PHP #${w.id})`);
    return {
      phpId: w.id, accion: existente ? 'usar' : 'crear', integraId: existente?.id ?? null,
      datos: { codigo: w.code, nombre: w.name, ubicacion: w.address ?? '', tipo: TIPOS_ALMACEN[norm(w.type)] ?? (norm(w.type) || 'general'), activo: w.status === 1 },
    };
  });
  const almacenPhp = new Map(almacenes.map((a) => [a.phpId, a]));

  const proveedores = suppliers.map((s) => {
    const existente = catalogo.proveedores.find((p) => norm(p.nombre) === norm(s.sup_name));
    return {
      phpId: s.sup_id, accion: existente ? 'usar' : 'crear', integraId: existente?.id ?? null,
      datos: { nombre: s.sup_name, direccion: s.sup_add ?? '', telefono: s.sup_phno == null ? '' : String(s.sup_phno), correo: s.sup_mail ?? '' },
    };
  });
  const proveedorPhp = new Map(proveedores.map((p) => [p.phpId, p]));

  const medicamentos = meds.map((m) => {
    const nombre = norm(m.med_name);
    const existente = catalogo.medicamentos.find((c) => norm(c.nombreComercial) === nombre
      || norm(c.nombreComercial) === norm(`${m.med_name} ${m.med_concen}`));
    const forma = FORMAS[norm(m.category)] ?? (norm(m.category) || 'sin definir');
    return {
      phpId: m.med_id, accion: existente ? 'usar' : 'crear', integraId: existente?.id ?? null,
      datos: {
        codigo: `NSIAF-${m.med_code}`, nombreComercial: m.med_name, principioActivo: m.med_name,
        concentracion: m.med_concen ?? '', formaFarmaceutica: forma, viaAdministracion: 'sin definir',
        grupoTerapeutico: 'sin clasificar', estado: 'activo',
      },
    };
  });
  const medPhp = new Map(medicamentos.map((m) => [m.phpId, m]));
  const medsPorId = new Map(meds.map((m) => [m.med_id, m]));

  // Lotes: manda purchase.remaining_qty; sin compras se usa meds como lote de apertura.
  const emparejado = emparejarTransferencias(dump);
  const { costoDe, stats: statsCosto } = crearCalculadorDeCosto(dump, costo, emparejado.origenDeDestino, medsPorId);
  const lotes = [];
  const agotados = [];
  const aperturas = [];
  const compradosPorMed = new Set();
  for (const p of purchase) {
    compradosPorMed.add(p.med_id);
    const alm = almacenPhp.get(p.warehouse_id);
    const med = medPhp.get(p.med_id);
    const codigo = p.p_id > 0 ? `OC-${p.p_id}` : `TRF-L${p.id}`; // P_ID=0: lote creado por una transferencia del PHP
    if (!alm) { advertencias.push(`Compra ${p.id}: almacén PHP #${p.warehouse_id} no existe; se omite`); continue; }
    if (!med) { advertencias.push(`Compra ${p.id}: medicamento PHP #${p.med_id} no existe; se omite`); continue; }
    const costoUnitario = costoDe(p);
    const destinoLista = p.remaining_qty > 0 ? lotes : agotados; // agotado: sin saldo; solo se migra si una transferencia lo cita
    destinoLista.push({
      soloReferencia: !(p.remaining_qty > 0),
      origen: 'compra', phpAlmacenId: p.warehouse_id, phpMedId: p.med_id, phpProveedorId: p.sup_id, lote: codigo,
      cantidadInicial: p.p_qty, existencia: p.remaining_qty, costoUnitario,
      fechaFabricacion: fechaISO(p.mfg_date), fechaVencimiento: fechaISO(p.exp_date), ubicacionRack: '',
      documento: p.p_id > 0 ? `Migración nsiaf — Orden N° ${p.p_id}` : `Migración nsiaf — Lote por transferencia #${p.id}`,
      phpPurchaseId: p.id, phpOrden: p.p_id,
    });
  }
  for (const m of meds) {
    if (compradosPorMed.has(m.med_id) || !(m.med_qty > 0)) continue;
    if (!m.med_expiration) { advertencias.push(`Medicamento ${m.med_id} (${m.med_name}): sin compras ni fecha de vencimiento; su saldo (${m.med_qty}) NO se migró`); continue; }
    if (!almacenPhp.get(m.warehouse_id)) { advertencias.push(`Medicamento ${m.med_id}: almacén PHP #${m.warehouse_id} no existe; se omite`); continue; }
    lotes.push({
      origen: 'meds', phpAlmacenId: m.warehouse_id, phpMedId: m.med_id, phpProveedorId: null, lote: m.med_lote || `NSIAF-${m.med_id}`,
      cantidadInicial: m.med_qty, existencia: m.med_qty, costoUnitario: dinero(m.med_price ?? 0),
      fechaFabricacion: null, fechaVencimiento: fechaISO(m.med_expiration), ubicacionRack: m.location_rack ?? '',
      documento: `Migración nsiaf — Saldo de apertura med ${m.med_id}`,
    });
    aperturas.push(m.med_id);
  }
  const partes = [];
  if (statsCosto.total) partes.push(`${statsCosto.total} compra(s) con costo TOTAL de la orden (se divide entre la cantidad)`);
  if (statsCosto.unitario) partes.push(`${statsCosto.unitario} con costo unitario`);
  if (statsCosto.inconsistente) partes.push(`${statsCosto.inconsistente} compra(s) con un costo que no es verosímil ni como unitario ni como total: se usó el costo típico del mismo medicamento (revise)`);
  if (statsCosto.heredado) partes.push(`${statsCosto.heredado} lote(s) por transferencia heredan el costo unitario del lote de origen`);
  if (statsCosto.mediana) partes.push(`${statsCosto.mediana} lote(s) toman la mediana de las compras del mismo medicamento`);
  if (statsCosto.precioVenta) partes.push(`${statsCosto.precioVenta} lote(s) sin ninguna referencia usan el precio de venta`);
  if (partes.length) advertencias.push(`Costos (modo «${costo}»): ${partes.join('; ')}.`);
  if (aperturas.length) {
    advertencias.push(`${aperturas.length} medicamento(s) no tenían compras y se migraron como lote de apertura desde meds (ids ${aperturas.join(', ')}); `
      + 'su costo es el precio de VENTA porque el PHP no guardaba el costo.');
  }

  // Descuadres entre lo que el PHP guardó en meds.MED_QTY y la suma de sus lotes
  const sumaLotes = new Map();
  for (const p of purchase) sumaLotes.set(p.med_id, (sumaLotes.get(p.med_id) ?? 0) + (p.remaining_qty ?? 0));
  const descuadres = meds
    .filter((m) => sumaLotes.has(m.med_id) && sumaLotes.get(m.med_id) !== m.med_qty)
    .map((m) => ({ phpMedId: m.med_id, nombre: m.med_name, medQty: m.med_qty, sumaLotes: sumaLotes.get(m.med_id), diferencia: sumaLotes.get(m.med_id) - m.med_qty }));

  const { transferencias, referenciados } = planificarTransferencias(dump, [...lotes, ...agotados], almacenPhp, medPhp, advertencias, emparejado);
  // Un lote agotado se conserva (con existencia 0) solo si el historial de transferencias lo necesita.
  for (const l of agotados) if (referenciados.has(l.phpPurchaseId)) lotes.push(l);
  const bitacora = planificarBitacora(dump);
  return { almacenes, proveedores, medicamentos, lotes, transferencias, bitacora: bitacora.migrar, bitacoraOmitida: bitacora.omitidas, advertencias, descuadres };
}

/** Las fechas del PHP no llevan zona: eran la hora local del servidor (Bolivia, UTC-4, sin horario de verano). */
const fechaDelPhp = (v) => `${String(v).replace(' ', 'T')}-04:00`;

const MAPA_BITACORA = {
  inventory: { entidad: 'medicamento', acciones: { CREATE: 'medicamento.crear', UPDATE: 'medicamento.actualizar', DELETE: 'medicamento.eliminar' } },
  suppliers: { entidad: 'proveedor', acciones: { CREATE: 'proveedor.crear', UPDATE: 'proveedor.actualizar', DELETE: 'proveedor.eliminar' } },
  purchases: { entidad: 'ingreso', acciones: { CREATE: 'ingreso.crear' } },
  transfers: { entidad: 'transferencia', acciones: { TRANSFER: 'transferencia.crear' } },
};
const CLAVE_SENSIBLE = /pass|pwd|token|secret|hash|clave/i;

/** El PHP guardó los valores como JSON dentro de JSON (a veces dos veces): se desenvuelve hasta obtener el objeto. */
function desenvolverJson(valor) {
  let v = valor;
  for (let i = 0; i < 4 && typeof v === 'string'; i += 1) {
    try { v = JSON.parse(v); } catch { return v; }
  }
  return v;
}

function sinSecretos(v) {
  if (Array.isArray(v)) return v.map(sinSecretos);
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).filter(([k]) => !CLAVE_SENSIBLE.test(k)).map(([k, x]) => [k, sinSecretos(x)]));
  }
  return v;
}

/**
 * Bitácora (audit_log) del PHP. Solo se migra lo que es de almacén: inventario, proveedores, compras y
 * transferencias. Se omiten los inicios de sesión (INTEGRA tiene los suyos), usuarios/empleados/clientes
 * (datos personales y credenciales) y ventas (POS descartado). Los valores se limpian de claves sensibles.
 */
function planificarBitacora(dump) {
  const filas = dump.audit_log ?? [];
  const migrar = [];
  const omitidas = {};
  for (const f of filas) {
    const mapa = MAPA_BITACORA[f.module];
    if (!mapa) { omitidas[f.module] = (omitidas[f.module] ?? 0) + 1; continue; }
    const accion = mapa.acciones[f.action] ?? `${mapa.entidad}.${String(f.action).toLowerCase()}`;
    const antes = sinSecretos(desenvolverJson(f.old_values));
    const despues = sinSecretos(desenvolverJson(f.new_values));
    const registro = f.record_id == null ? '' : String(f.record_id);
    let documento = registro;
    if (f.module === 'purchases' && registro) documento = `OC-${registro}`;
    if (f.module === 'transfers' && /^\d+$/.test(registro)) documento = `TRF-NSIAF-${registro.padStart(5, '0')}`;
    const nombre = [despues, antes].map((o) => o && typeof o === 'object' && (o.name ?? o.med_name ?? o.sup_name)).find(Boolean);
    migrar.push({
      origenId: String(f.id),
      fecha: fechaDelPhp(f.created_at),
      usuario: `${f.user_id} (${f.user_role})`,
      accion, entidad: mapa.entidad, documento,
      resumen: `[sistema anterior] ${accion}${documento ? ` · ${documento}` : ''}${nombre ? ` · ${nombre}` : ''}`,
      datos: { moduloPhp: f.module, accionPhp: f.action, antes: antes ?? null, despues: despues ?? null },
      ip: f.ip_address ?? '',
    });
  }
  return { migrar, omitidas };
}

/**
 * Historial de transferencias del PHP. `transfer_items.source_lot_id` apunta al ORDEN (purchase.p_id)
 * del lote de origen, no a su id de fila; los lotes que la transferencia creó en el destino son las
 * filas con p_id = 0, que se emparejan por (almacén destino, medicamento, cantidad) en orden de id.
 * Donde el dato del PHP no permite saber el lote (test con source_lot_id 0 o 1) el renglón se migra
 * igual, sin lote: el documento y las cantidades se conservan.
 */
function planificarTransferencias(dump, lotes, almacenPhp, medPhp, advertencias, emparejado = emparejarTransferencias(dump)) {
  const transfers = dump.transfers ?? [];
  const items = dump.transfer_items ?? [];
  const referenciados = new Set();
  const loteDeCompra = (c) => (c ? lotes.find((l) => l.phpPurchaseId === c.id) : undefined);
  const resultado = [];
  let sinLote = 0;

  for (const t of transfers) {
    const origen = almacenPhp.get(t.from_warehouse_id);
    const destino = almacenPhp.get(t.to_warehouse_id);
    if (!origen || !destino) { advertencias.push(`Transferencia ${t.id}: almacén origen o destino no existe; se omite`); continue; }
    const detalles = [];
    for (const it of items.filter((i) => i.transfer_id === t.id)) {
      const med = medPhp.get(it.med_id);
      if (!med) { advertencias.push(`Transferencia ${t.id}: medicamento PHP #${it.med_id} no existe; renglón omitido`); continue; }
      const { compraOrigen, compraDestino } = emparejado.porItem.get(it.id) ?? {};
      const lOrigen = loteDeCompra(compraOrigen);
      const lDestino = loteDeCompra(compraDestino);
      if (compraOrigen && lOrigen) referenciados.add(compraOrigen.id);
      if (compraDestino && lDestino) referenciados.add(compraDestino.id);
      if (!lOrigen || !lDestino) sinLote += 1;
      detalles.push({
        phpMedId: it.med_id, cantidad: it.quantity,
        // el `price` del PHP es el p_cost copiado de la orden de origen; se usa el costo unitario ya resuelto del lote
        costoUnitario: lOrigen ? lOrigen.costoUnitario : (lDestino ? lDestino.costoUnitario : dinero(it.price ?? 0)),
        loteOrigen: lOrigen ? lOrigen.lote : null, loteDestino: lDestino ? lDestino.lote : null,
        phpAlmacenOrigen: t.from_warehouse_id, phpAlmacenDestino: t.to_warehouse_id,
      });
    }
    if (detalles.length === 0) continue;
    resultado.push({
      phpId: t.id, codigo: `TRF-NSIAF-${String(t.id).padStart(5, '0')}`, fecha: fechaDelPhp(t.transfer_date),
      phpAlmacenOrigen: t.from_warehouse_id, phpAlmacenDestino: t.to_warehouse_id,
      observaciones: t.notes ?? '', detalles,
    });
  }
  if (sinLote) advertencias.push(`${sinLote} renglón(es) de transferencias históricas no se pudieron ligar a un lote concreto (datos de prueba del PHP); se migran sin lote.`);
  return { transferencias: resultado, referenciados };
}

// ── Aplicación ───────────────────────────────────────────────────

async function aplicar(prisma, plan) {
  const r = { almacenes: 0, proveedores: 0, medicamentos: 0, lotes: 0, lotesOmitidos: 0, unidades: 0, lotesHistoricos: 0, transferencias: 0, transferenciasOmitidas: 0, bitacora: 0 };
  await prisma.$transaction(async (tx) => {
    for (const a of plan.almacenes) {
      if (a.accion === 'crear') {
        const existe = await tx.almacen.findUnique({ where: { codigo: a.datos.codigo } });
        a.integraId = existe ? existe.id : (await tx.almacen.create({ data: a.datos })).id;
        if (!existe) r.almacenes += 1;
      }
    }
    for (const p of plan.proveedores) {
      if (p.accion === 'crear') {
        const existe = await tx.proveedor.findUnique({ where: { nombre: p.datos.nombre } });
        p.integraId = existe ? existe.id : (await tx.proveedor.create({ data: p.datos })).id;
        if (!existe) r.proveedores += 1;
      }
    }
    for (const m of plan.medicamentos) {
      if (m.accion === 'crear') {
        const existe = await tx.medicamento.findUnique({ where: { codigo: m.datos.codigo } });
        m.integraId = existe ? existe.id : (await tx.medicamento.create({ data: m.datos })).id;
        if (!existe) r.medicamentos += 1;
      }
    }
    const idAlmacen = new Map(plan.almacenes.map((a) => [a.phpId, a.integraId]));
    const idMed = new Map(plan.medicamentos.map((m) => [m.phpId, m.integraId]));
    const idProv = new Map(plan.proveedores.map((p) => [p.phpId, p.integraId]));

    for (const l of plan.lotes) {
      const almacenId = idAlmacen.get(l.phpAlmacenId);
      const medicamentoId = idMed.get(l.phpMedId);
      const existe = await tx.loteAlmacen.findFirst({ where: { almacenId, medicamentoId, lote: l.lote } });
      if (existe) { r.lotesOmitidos += 1; continue; }
      const creado = await tx.loteAlmacen.create({
        data: {
          almacenId, medicamentoId, proveedorId: idProv.get(l.phpProveedorId) ?? null, lote: l.lote,
          cantidadInicial: l.cantidadInicial, existencia: l.existencia, costoUnitario: l.costoUnitario,
          fechaFabricacion: l.fechaFabricacion ? new Date(l.fechaFabricacion) : null,
          fechaVencimiento: new Date(l.fechaVencimiento), ubicacionRack: l.ubicacionRack,
        },
      });
      if (l.soloReferencia) { r.lotesHistoricos += 1; continue; } // agotado: sin saldo ni movimiento
      await tx.movimientoAlmacen.create({
        data: {
          almacenId, medicamentoId, loteId: creado.id, tipo: 'ingreso', cantidad: l.existencia,
          saldoLote: l.existencia, documento: l.documento, usuario: 'migración nsiaf',
          observaciones: 'Saldo inicial migrado del sistema anterior',
        },
      });
      r.lotes += 1;
      r.unidades += l.existencia;
    }

    // Historial de transferencias (documentos; el stock ya está en los lotes migrados)
    for (const t of plan.transferencias) {
      const codigo = t.codigo;
      if (await tx.transferenciaCabecera.findUnique({ where: { codigo } })) { r.transferenciasOmitidas += 1; continue; }
      const origenId = idAlmacen.get(t.phpAlmacenOrigen);
      const destinoId = idAlmacen.get(t.phpAlmacenDestino);
      if (!origenId || !destinoId || origenId === destinoId) { r.transferenciasOmitidas += 1; continue; }
      const cab = await tx.transferenciaCabecera.create({
        data: {
          codigo, fecha: new Date(t.fecha), almacenOrigenId: origenId, almacenDestinoId: destinoId,
          usuario: 'migración nsiaf', observaciones: t.observaciones, estado: 'completada',
          despachadaEn: new Date(t.fecha), despachadaPor: 'migración nsiaf', recibidaEn: new Date(t.fecha), recibidaPor: 'migración nsiaf',
        },
      });
      for (const d of t.detalles) {
        const medicamentoId = idMed.get(d.phpMedId);
        const lo = d.loteOrigen ? await tx.loteAlmacen.findFirst({ where: { almacenId: origenId, medicamentoId, lote: d.loteOrigen } }) : null;
        const ld = d.loteDestino ? await tx.loteAlmacen.findFirst({ where: { almacenId: destinoId, medicamentoId, lote: d.loteDestino } }) : null;
        await tx.transferenciaDetalle.create({
          data: {
            cabeceraId: cab.id, medicamentoId, cantidad: d.cantidad, cantidadRecibida: d.cantidad, costoUnitario: d.costoUnitario,
            loteOrigenId: lo ? lo.id : null, loteDestinoId: ld ? ld.id : null,
          },
        });
      }
      r.transferencias += 1;
    }

    // Bitácora del sistema anterior: idempotente (único por origen + id de fila original).
    if (plan.bitacora.length) {
      const res = await tx.bitacoraAlmacen.createMany({
        data: plan.bitacora.map((b) => ({
          fecha: new Date(b.fecha), usuario: b.usuario, accion: b.accion, entidad: b.entidad, documento: b.documento,
          resumen: b.resumen, datos: b.datos, origen: 'nsiaf', origenId: b.origenId, ip: b.ip,
        })),
        skipDuplicates: true,
      });
      r.bitacora = res.count;
    }
    if (r.lotes + r.transferencias + r.bitacora + r.almacenes + r.proveedores + r.medicamentos > 0) {
      await tx.bitacoraAlmacen.create({
        data: {
          usuario: 'migración nsiaf', accion: 'migracion.nsiaf', entidad: 'migracion',
          resumen: `Migración del sistema PHP: ${r.lotes} lote(s) con saldo, ${r.transferencias} transferencia(s), ${r.bitacora} renglón(es) de bitácora, ${r.almacenes} almacén(es), ${r.proveedores} proveedor(es), ${r.medicamentos} medicamento(s)`,
          datos: { ...r }, origen: 'integra',
        },
      });
    }
  }, { timeout: 120000 });
  return r;
}

// ── CLI ──────────────────────────────────────────────────────────

function leerArgs(argv) {
  const args = { ruta: null, aplicar: false, costo: 'auto', mapaAlmacenes: {} };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--aplicar') args.aplicar = true;
    else if (a === '--costo') args.costo = argv[++i];
    else if (a === '--mapa-almacenes') args.mapaAlmacenes = JSON.parse(argv[++i]);
    else if (!a.startsWith('--') && !args.ruta) args.ruta = a;
    else throw new Error(`Argumento desconocido: ${a}`);
  }
  if (!args.ruta) throw new Error('Uso: node scripts/migrar-nsiaf.js <pharmacy.sql> [--aplicar] [--costo auto|unitario|total] [--mapa-almacenes \'{"1":1}\']');
  if (!['auto', 'unitario', 'total'].includes(args.costo)) throw new Error('--costo debe ser "auto", "unitario" o "total"');
  return args;
}

function imprimirPlan(plan) {
  const cuenta = (lista, a) => lista.filter((x) => x.accion === a).length;
  console.log('\n== Plan de migración ==');
  console.log(`Almacenes:     ${cuenta(plan.almacenes, 'usar')} existentes, ${cuenta(plan.almacenes, 'crear')} a crear`);
  console.log(`Proveedores:   ${cuenta(plan.proveedores, 'usar')} existentes, ${cuenta(plan.proveedores, 'crear')} a crear`);
  console.log(`Medicamentos:  ${cuenta(plan.medicamentos, 'usar')} ya en el catálogo, ${cuenta(plan.medicamentos, 'crear')} a crear (datos clínicos por completar)`);
  const conSaldo = plan.lotes.filter((l) => l.existencia > 0);
  const unidades = conSaldo.reduce((s, l) => s + l.existencia, 0);
  const valor = conSaldo.reduce((s, l) => s + l.existencia * l.costoUnitario, 0);
  const hoy = new Date().toISOString().slice(0, 10);
  const vencidos = conSaldo.filter((l) => l.fechaVencimiento < hoy);
  console.log(`Lotes:         ${conSaldo.length} con saldo (${unidades} unidades, valor ${dinero(valor)})`);
  console.log(`               ${vencidos.length} ya vencidos (${vencidos.reduce((s, l) => s + l.existencia, 0)} unidades): quedarán como «vencido» para dar de baja`);
  const omitidas = Object.entries(plan.bitacoraOmitida).map(([m, n]) => `${m}: ${n}`).join(', ');
  console.log(`Bitácora del PHP: ${plan.bitacora.length} renglón(es) de almacén a migrar${omitidas ? ` (se omiten, por no ser de almacén o contener credenciales: ${omitidas})` : ''}`);
  console.log(`Transferencias históricas: ${plan.transferencias.length} (${plan.transferencias.reduce((n, t) => n + t.detalles.length, 0)} renglones)`);
  if (plan.descuadres.length) {
    console.log('\nDescuadres del sistema PHP (meds.MED_QTY ≠ suma de lotes; se migra la suma de lotes):');
    for (const d of plan.descuadres) console.log(`  med ${d.phpMedId} ${d.nombre}: MED_QTY=${d.medQty}, lotes=${d.sumaLotes} (${d.diferencia > 0 ? '+' : ''}${d.diferencia})`);
  }
  if (plan.advertencias.length) {
    console.log('\nAdvertencias:');
    for (const w of plan.advertencias) console.log(`  - ${w}`);
  }
}

async function main() {
  const args = leerArgs(process.argv.slice(2));
  const dump = parsearDump(fs.readFileSync(args.ruta, 'utf8'));
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  try {
    const catalogo = {
      almacenes: await prisma.almacen.findMany({ select: { id: true, codigo: true } }),
      medicamentos: await prisma.medicamento.findMany({ select: { id: true, codigo: true, nombreComercial: true } }),
      proveedores: await prisma.proveedor.findMany({ select: { id: true, nombre: true } }),
    };
    const plan = planificar(dump, catalogo, { costo: args.costo, mapaAlmacenes: args.mapaAlmacenes });
    imprimirPlan(plan);
    if (!args.aplicar) { console.log('\n(Simulación: no se escribió nada. Agregue --aplicar para migrar.)'); return; }
    const r = await aplicar(prisma, plan);
    console.log(`\nMigrado: ${r.almacenes} almacenes, ${r.proveedores} proveedores, ${r.medicamentos} medicamentos, ${r.lotes} lotes con saldo (${r.unidades} unidades) + ${r.lotesHistoricos} lotes agotados citados por transferencias, ${r.transferencias} transferencias históricas y ${r.bitacora} renglones de bitácora; ${r.lotesOmitidos} lotes y ${r.transferenciasOmitidas} transferencias ya existían.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => { console.error(`Error: ${err.message}`); process.exit(1); });
}

module.exports = { parsearDump, planificar, aplicar, norm, desenvolverJson, sinSecretos };
