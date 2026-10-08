#!/usr/bin/env node
require('dotenv').config();
/**
 * Importa a INTEGRA los DATOS REALES del mÃƒÆ’Ã‚Â³dulo PHP Ãƒâ€šÃ‚Â«inventario-cajasaludÃƒâ€šÃ‚Â» desde su volcado MySQL
 * (inventario_cajasalud.sql): proveedores, destinos (establecimientos), ingresos, lotes (con su
 * existencia actual), salidas y cierres mensuales congelados.
 *
 *   node scripts/migrar-inventario-institucional-mysql.js ruta/inventario_cajasalud.sql             # solo informa
 *   node scripts/migrar-inventario-institucional-mysql.js ruta/inventario_cajasalud.sql --aplicar   # escribe
 *
 * Reglas:
 *  - Requiere haber corrido antes instalar-inventario-institucional.js (necesita el catÃƒÆ’Ã‚Â¡logo de productos).
 *  - Los productos se enlazan por CÃƒÆ’Ã¢â‚¬Å“DIGO (el id de MySQL no sirve en INTEGRA). Lo que no exista se reporta y se omite.
 *  - Conserva los id de ingresos, lotes y salidas, asÃƒÆ’Ã‚Â­ Ãƒâ€šÃ‚Â«N.Ãƒâ€šÃ‚Âº 2Ãƒâ€šÃ‚Â» sigue siendo la misma nota; luego realinea las secuencias.
 *  - NO migra `users` (ni contraseÃƒÆ’Ã‚Â±as): los usuarios de INTEGRA se crean desde Seguridad. Los ingresos/salidas quedan
 *    con usuario nulo; Ãƒâ€šÃ‚Â«recibido porÃƒâ€šÃ‚Â» y Ãƒâ€šÃ‚Â«solicitado porÃƒâ€šÃ‚Â» sÃƒÆ’Ã‚Â­ se conservan como texto.
 *  - Es una carga inicial: se niega a correr si ya hay ingresos, lotes o salidas en las tablas iin_*.
 */
const fs = require('fs');

function parsearValores(texto) {
  const filas = [];
  let i = 0;
  const n = texto.length;
  const leerValor = () => {
    while (texto[i] === ' ' || texto[i] === '\n' || texto[i] === '\r' || texto[i] === '\t') i++;
    if (texto[i] === "'") {
      i++;
      let s = '';
      while (i < n) {
        const c = texto[i];
        if (c === '\\') {
          const sig = texto[i + 1];
          const mapa = { n: '\n', r: '\r', t: '\t', 0: '\0', Z: '\x1a' };
          s += mapa[sig] !== undefined ? mapa[sig] : sig;
          i += 2;
        } else if (c === "'") {
          if (texto[i + 1] === "'") { s += "'"; i += 2; } else { i++; break; }
        } else { s += c; i++; }
      }
      return s;
    }
    let j = i;
    while (j < n && texto[j] !== ',' && texto[j] !== ')') j++;
    const crudo = texto.slice(i, j).trim();
    i = j;
    if (crudo.toUpperCase() === 'NULL') return null;
    const num = Number(crudo);
    return Number.isNaN(num) ? crudo : num;
  };
  while (i < n) {
    while (i < n && texto[i] !== '(') i++;
    if (i >= n) break;
    i++;
    const fila = [];
    for (;;) {
      fila.push(leerValor());
      while (texto[i] === ' ') i++;
      if (texto[i] === ',') { i++; continue; }
      if (texto[i] === ')') { i++; break; }
      throw new Error(`Volcado inesperado cerca de la posiciÃƒÆ’Ã‚Â³n ${i}: ${texto.slice(i, i + 40)}`);
    }
    filas.push(fila);
    while (i < n && texto[i] !== ',' && texto[i] !== ';' && texto[i] !== '(') i++;
    if (texto[i] === ';') break;
    if (texto[i] === ',') i++;
  }
  return filas;
}

/** Filas de una tabla como objetos {columna: valor}, juntando todos sus INSERT (vacÃƒÆ’Ã‚Â­o si no hay). */
function leerTabla(sql, tabla) {
  const re = new RegExp(`INSERT INTO \`${tabla}\` \\(([^)]*)\\) VALUES`, 'g');
  const filas = [];
  let m;
  while ((m = re.exec(sql)) !== null) {
    const columnas = m[1].split(',').map((c) => c.trim().replace(/`/g, ''));
    const inicio = re.lastIndex;
    let j = inicio;
    let enCadena = false;
    while (j < sql.length) {
      const c = sql[j];
      if (enCadena) {
        if (c === '\\') j++;
        else if (c === "'") { if (sql[j + 1] === "'") j++; else enCadena = false; }
      } else if (c === "'") enCadena = true;
      else if (c === ';') break;
      j++;
    }
    for (const valores of parsearValores(sql.slice(inicio, j + 1))) {
      const fila = {};
      columnas.forEach((col, k) => { fila[col] = valores[k]; });
      filas.push(fila);
    }
  }
  return filas;
}

const texto = (v) => { if (v === null || v === undefined) return null; const s = String(v).trim(); return s === '' ? null : s; };
const soloFecha = (v) => (v && !String(v).startsWith('0000') ? String(v).slice(0, 10) : null);
const fechaHora = (v) => (v && !String(v).startsWith('0000') ? new Date(`${String(v).replace(' ', 'T')}-04:00`) : null);
const aFecha = (s) => (s ? new Date(`${s}T00:00:00.000Z`) : null);
const clave = (n) => String(n ?? '').trim().toLowerCase();

/** Convierte el volcado en filas listas para insertar + advertencias. No toca la base. */
function planificar(sql, codigosProducto) {
  const avisos = [];
  const medicamentos = new Map(leerTabla(sql, 'medicamentos').map((m) => [m.id, m]));
  const codigoDeMed = (id) => medicamentos.get(id)?.codigo ?? null;

  // Proveedores: sin repetir por nombre (la base lo exige sin distinguir mayÃƒÆ’Ã‚Âºsculas).
  const provPorId = new Map(); const provPorNombre = new Map(); const proveedores = [];
  for (const p of leerTabla(sql, 'proveedores')) {
    const k = clave(p.nombre);
    if (!k) continue;
    if (provPorNombre.has(k)) { provPorId.set(p.id, provPorNombre.get(k)); avisos.push(`Proveedor duplicado Ãƒâ€šÃ‚Â«${p.nombre}Ãƒâ€šÃ‚Â» (id ${p.id}) fusionado`); continue; }
    provPorNombre.set(k, p.id); provPorId.set(p.id, p.id);
    proveedores.push({ id: p.id, nombre: String(p.nombre).trim(), nit: texto(p.nit), contacto: texto(p.contacto), telefono: texto(p.telefono), direccion: texto(p.direccion), activo: Boolean(p.estado), creadoEn: fechaHora(p.created_at) ?? new Date() });
  }

  const unidades = leerTabla(sql, 'establecimientos').map((e) => ({ id: e.id, nombre: String(e.nombre).trim(), sigla: texto(e.sigla), tipo: texto(e.tipo), activo: Boolean(e.estado) }));

  const ingresos = leerTabla(sql, 'ingresos').map((i) => ({
    id: i.id, proveedorId: provPorId.get(i.proveedor_id) ?? null, usuarioId: null, almacen: i.almacen || 'REGIONAL LA PAZ', fechaIngreso: soloFecha(i.fecha_ingreso),
    numeroNota: texto(i.numero_nota), numeroRemision: texto(i.numero_remision), numeroFactura: texto(i.numero_factura),
    numeroOrdenCompra: texto(i.numero_orden_compra), tipoIngreso: i.tipo_ingreso || 'compra_local', observacion: texto(i.observacion),
    recibidoPor: i.recibido_por || 'ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â', autorizadoPor: i.autorizado_por || 'CAJA NACIONAL DE CAMINOS', creadoEn: fechaHora(i.created_at) ?? new Date(),
  }));
  for (const i of ingresos) if (!i.proveedorId) avisos.push(`Ingreso ${i.id} sin proveedor vÃƒÆ’Ã‚Â¡lido: se omitirÃƒÆ’Ã‚Â¡`);
  const ingresosOk = ingresos.filter((i) => i.proveedorId);
  const idsIngreso = new Set(ingresosOk.map((i) => i.id));

  const lotes = []; const sinProducto = new Set();
  for (const l of leerTabla(sql, 'lotes')) {
    const codigo = codigoDeMed(l.medicamento_id);
    if (!codigo || !codigosProducto.has(codigo)) { sinProducto.add(codigo ?? `medicamento_id ${l.medicamento_id}`); continue; }
    if (l.ingreso_id && !idsIngreso.has(l.ingreso_id)) { avisos.push(`Lote ${l.id} apunta a un ingreso omitido`); continue; }
    if (!(l.cantidad_inicial > 0) || l.cantidad_actual < 0 || l.cantidad_actual > l.cantidad_inicial) { avisos.push(`Lote ${l.id} con cantidades incoherentes: se omitirÃƒÆ’Ã‚Â¡`); continue; }
    lotes.push({ id: l.id, productoCodigo: codigo, ingresoId: l.ingreso_id ?? null, proveedorId: provPorId.get(l.proveedor_id) ?? null, codigoLote: String(l.codigo_lote), fechaVencimiento: soloFecha(l.fecha_vencimiento), cantidadInicial: l.cantidad_inicial, cantidadActual: l.cantidad_actual, precioUnitario: l.precio_unitario ?? 0, importeTotal: l.importe_total ?? 0, creadoEn: fechaHora(l.created_at) ?? new Date() });
  }
  if (sinProducto.size) avisos.push(`Productos de lotes que no existen en el catÃƒÆ’Ã‚Â¡logo de INTEGRA (se omitieron sus lotes): ${[...sinProducto].join(', ')}`);
  const idsLote = new Set(lotes.map((l) => l.id));

  const salidas = leerTabla(sql, 'salidas').map((s) => ({
    id: s.id, numeroSalida: s.numero_salida ?? s.id, fechaSalida: soloFecha(s.fecha_salida), almacenOrigen: s.almacen_origen || 'REGIONAL LA PAZ', numeroPedido: texto(s.numero_pedido),
    unidadId: s.establecimiento_id, solicitadoPor: s.solicitado_por || 'ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â', entregadoA: texto(s.entregado_a), observaciones: texto(s.observaciones), estado: s.estado === 'ANULADA' ? 'ANULADA' : 'ACTIVA', creadoEn: fechaHora(s.created_at) ?? new Date(),
  }));
  const idsSalida = new Set(salidas.map((s) => s.id));
  const detalles = leerTabla(sql, 'detalle_salidas').filter((d) => idsSalida.has(d.salida_id) && idsLote.has(d.lote_id)).map((d) => ({ id: d.id, salidaId: d.salida_id, loteId: d.lote_id, cantidad: d.cantidad }));

  const cierres = leerTabla(sql, 'cierres_mensuales').map((c) => ({
    id: c.id, almacen: c.almacen, periodo: soloFecha(c.periodo), fechaDesde: soloFecha(c.fecha_desde), fechaHasta: soloFecha(c.fecha_hasta), estado: c.estado, totalItems: c.total_items,
    importeSaldoAnterior: c.importe_saldo_anterior, importeIngresosTransferencia: c.importe_ingresos_transferencia, importeIngresosCompraLocal: c.importe_ingresos_compra_local,
    importeTotalIngresos: c.importe_total_ingresos, importeEgresos: c.importe_egresos, importeSaldoMes: c.importe_saldo_mes, observacion: texto(c.observacion), cerradoEn: fechaHora(c.cerrado_en),
  }));
  const idsCierre = new Set(cierres.map((c) => c.id));
  const cierreDetalles = leerTabla(sql, 'cierre_mensual_detalles').filter((d) => idsCierre.has(d.cierre_mensual_id)).map((d) => ({
    cierreId: d.cierre_mensual_id, productoCodigo: d.codigo, partidaCodigo: texto(d.partida_codigo), codigo: texto(d.codigo), descripcion: d.descripcion, formaFarmaceutica: texto(d.forma_farmaceutica), grupoProducto: texto(d.grupo_producto),
    saldoAnteriorCantidad: d.saldo_anterior_cantidad, saldoAnteriorPrecio: d.saldo_anterior_precio, saldoAnteriorImporte: d.saldo_anterior_importe,
    transferenciaCantidad: d.transferencia_cantidad, transferenciaPrecio: d.transferencia_precio, transferenciaImporte: d.transferencia_importe,
    compraLocalCantidad: d.compra_local_cantidad, compraLocalPrecio: d.compra_local_precio, compraLocalImporte: d.compra_local_importe,
    totalIngresosCantidad: d.total_ingresos_cantidad, totalIngresosPrecio: d.total_ingresos_precio, totalIngresosImporte: d.total_ingresos_importe,
    egresoCantidad: d.egreso_cantidad, egresoImporte: d.egreso_importe, saldoMesCantidad: d.saldo_mes_cantidad, saldoMesPrecio: d.saldo_mes_precio, saldoMesImporte: d.saldo_mes_importe,
  }));
  return { proveedores, unidades, ingresos: ingresosOk, lotes, salidas, detalles, cierres, cierreDetalles, avisos };
}

async function aplicar(plan, prisma) {
  const hay = (await prisma.iinIngreso.count()) + (await prisma.iinLote.count()) + (await prisma.iinSalida.count());
  if (hay > 0) throw new Error('Ya hay ingresos, lotes o salidas en las tablas iin_*: esta carga es solo inicial. No se escribiÃƒÆ’Ã‚Â³ nada.');
  const productos = new Map((await prisma.iinProducto.findMany({ select: { id: true, codigo: true } })).map((p) => [p.codigo, p.id]));
  const trozos = (arr, n = 500) => Array.from({ length: Math.ceil(arr.length / n) }, (_, k) => arr.slice(k * n, (k + 1) * n));

  await prisma.$transaction(async (tx) => {
    // Proveedores y unidades: por nombre; si ya existen (catÃƒÆ’Ã‚Â¡logo oficial) se reutilizan.
    const mapProv = new Map(); const mapUni = new Map();
    const mapAlmacen = new Map();
    const nombreAlmacen = (valor) => String(valor || 'REGIONAL LA PAZ').trim().toUpperCase() || 'REGIONAL LA PAZ';
    const nombresAlmacen = new Set(['REGIONAL LA PAZ', ...plan.ingresos.map(i => nombreAlmacen(i.almacen)), ...plan.salidas.map(s => nombreAlmacen(s.almacenOrigen)), ...plan.cierres.map(c => nombreAlmacen(c.almacen))]);
    for (const nombre of nombresAlmacen) {
      const existente = await tx.iinAlmacen.findUnique({ where: { nombre } });
      mapAlmacen.set(nombre, existente ? existente.id : (await tx.iinAlmacen.create({ data: { nombre } })).id);
    }
    for (const p of plan.proveedores) {
      const ex = await tx.iinProveedor.findFirst({ where: { nombre: { equals: p.nombre, mode: 'insensitive' } } });
      mapProv.set(p.id, ex ? ex.id : (await tx.iinProveedor.create({ data: { nombre: p.nombre, nit: p.nit, contacto: p.contacto, telefono: p.telefono, direccion: p.direccion, activo: p.activo, creadoEn: p.creadoEn } })).id);
    }
    for (const x of plan.unidades) {
      const ex = await tx.iinUnidad.findUnique({ where: { nombre: x.nombre } });
      mapUni.set(x.id, ex ? ex.id : (await tx.iinUnidad.create({ data: { nombre: x.nombre, sigla: x.sigla, tipo: x.tipo, activo: x.activo } })).id);
    }
    for (const g of trozos(plan.ingresos)) {
      await tx.iinIngreso.createMany({ data: g.map((i) => ({ ...i, almacen: nombreAlmacen(i.almacen), almacenId: mapAlmacen.get(nombreAlmacen(i.almacen)), proveedorId: mapProv.get(i.proveedorId), fechaIngreso: aFecha(i.fechaIngreso) })) });
    }
    for (const g of trozos(plan.lotes)) {
      await tx.iinLote.createMany({ data: g.map(({ productoCodigo, ...l }) => ({ ...l, almacenId: mapAlmacen.get(nombreAlmacen(plan.ingresos.find(i => i.id === l.ingresoId)?.almacen)), productoId: productos.get(productoCodigo), proveedorId: l.proveedorId ? mapProv.get(l.proveedorId) : null, fechaVencimiento: aFecha(l.fechaVencimiento) })) });
    }
    for (const s of plan.salidas) {
      await tx.iinSalida.create({ data: { ...s, almacenOrigen: nombreAlmacen(s.almacenOrigen), almacenId: mapAlmacen.get(nombreAlmacen(s.almacenOrigen)), unidadId: mapUni.get(s.unidadId), usuarioId: 0, fechaSalida: aFecha(s.fechaSalida) } });
    }
    if (plan.detalles.length) await tx.iinSalidaDetalle.createMany({ data: plan.detalles });
    for (const c of plan.cierres) {
      await tx.iinCierre.create({ data: { ...c, almacen: nombreAlmacen(c.almacen), periodo: aFecha(c.periodo), fechaDesde: aFecha(c.fechaDesde), fechaHasta: aFecha(c.fechaHasta) } });
    }
    for (const g of trozos(plan.cierreDetalles)) {
      await tx.iinCierreDetalle.createMany({ data: g.map(({ productoCodigo, ...d }) => ({ ...d, productoId: productos.get(productoCodigo) ?? null })) });
    }
  }, { timeout: 120000 });

  // Las filas entraron con id explÃƒÆ’Ã‚Â­cito: se realinean las secuencias para que el siguiente id no choque.
  for (const [tabla, col] of [['iin_ingresos', 'ing_id'], ['iin_lotes', 'lot_id'], ['iin_salidas', 'sal_id'], ['iin_salida_detalles', 'sdt_id'], ['iin_cierres', 'cie_id']]) {
    await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('${tabla}', '${col}'), COALESCE((SELECT MAX(${col}) FROM ${tabla}), 0) + 1, false)`);
  }
}

async function main() {
  const ruta = process.argv[2];
  if (!ruta || ruta.startsWith('--')) { console.error('Uso: node scripts/migrar-inventario-institucional-mysql.js ruta/inventario_cajasalud.sql [--aplicar]'); process.exit(1); }
  const prisma = require('../src/config/prisma-client');
  try {
    const [{ base }] = await prisma.$queryRaw`SELECT current_database() AS base`;
    if (base !== 'integra') throw new Error(`Se esperaba la base integra; conexiÃƒÆ’Ã‚Â³n actual: ${base}.`);
    const codigos = new Set((await prisma.iinProducto.findMany({ select: { codigo: true } })).map((p) => p.codigo));
    if (!codigos.size) throw new Error('El catÃƒÆ’Ã‚Â¡logo de productos estÃƒÆ’Ã‚Â¡ vacÃƒÆ’Ã‚Â­o: corre primero scripts/instalar-inventario-institucional.js');
    const plan = planificar(fs.readFileSync(ruta, 'utf8'), codigos);
    console.log(`Proveedores ${plan.proveedores.length} Ãƒâ€šÃ‚Â· Unidades ${plan.unidades.length} Ãƒâ€šÃ‚Â· Ingresos ${plan.ingresos.length} Ãƒâ€šÃ‚Â· Lotes ${plan.lotes.length} Ãƒâ€šÃ‚Â· Salidas ${plan.salidas.length} (${plan.detalles.length} lÃƒÆ’Ã‚Â­neas) Ãƒâ€šÃ‚Â· Cierres ${plan.cierres.length} (${plan.cierreDetalles.length} lÃƒÆ’Ã‚Â­neas)`);
    plan.avisos.forEach((a) => console.warn(`ÃƒÂ¢Ã…Â¡Ã‚Â  ${a}`));
    if (!process.argv.includes('--aplicar')) { console.log('Solo informe. Agrega --aplicar para escribir en la base.'); return; }
    await aplicar(plan, prisma);
    console.log('Carga completada.');
  } finally { await prisma.$disconnect(); }
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1; });
module.exports = { parsearValores, leerTabla, planificar };
