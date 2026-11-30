#!/usr/bin/env node
/**
 * Datos de PRUEBA para el módulo Farmacia ya fusionado con Farmadoc.
 *
 * NO crea ni modifica usuarios: usa los que ya existen en Integra.
 *
 * Crea (sin vaciar nada):
 *   - Sucursales de demostración, marcadas con "(Demo)" en el nombre, repartidas en varios
 *     departamentos (para que el mapa se vea poblado) y un catálogo de 10 insumos.
 *   - Reportes mensuales (Kardex) de 8 sucursales para los 3 últimos meses, en distintos estados
 *     (validado, enviado, devuelto con comentario, borrador y "sin reporte"), con saldos
 *     encadenados mes a mes y algunos insumos bajo el stock mínimo.
 *   - Notificaciones de ejemplo.
 *   - (Opcional, si ya corriste `npm run seed`) lotes de Almacén Central con vencidos, por vencer
 *     y stock bajo para probar la parte de farmacia hospitalaria.
 *
 * Los reportes y notificaciones se asignan a usuarios YA existentes:
 *   - creador:   --usuario=<login>; si no se indica, el primer usuario activo con rol 13 (supervisor
 *                de farmacia) y, si no hay, el primer administrador.
 *   - validador: --validador=<login>; si no se indica, el primer administrador activo.
 *
 * Es idempotente. No pisa datos reales: un reporte existente en una sucursal que no es de demo no se toca.
 *
 *   node seed/datos-prueba-farmacia.js                         # crea / actualiza
 *   node seed/datos-prueba-farmacia.js --usuario=jperez        # elige el usuario creador
 *   node seed/datos-prueba-farmacia.js --quitar                # borra sucursales (Demo), reportes, notificaciones y lotes de prueba
 */
require('dotenv').config();

const ROL_ADMIN = 1;
const ROL_SUPERVISOR = 13;
const PREFIJO_DOC = 'DEMO-';
/** Se agrega al nombre de cada sucursal de prueba: así se distinguen y se pueden quitar sin tocar las reales. */
const SUFIJO_DEMO = ' (Demo)';

// ── Catálogo ──────────────────────────────────────────────────────────────
// Los nombres de categoría e insumo coinciden con los de farmadoc.json: si ya lo importaste,
// se reutilizan en vez de duplicarse.
const CATEGORIAS = ['Medicamentos', 'Soluciones antisépticas', 'Material de curación', 'Insumos de bioseguridad', 'Material quirúrgico'];
const INSUMOS = [
  { nombre: 'Paracetamol 500mg', categoria: 'Medicamentos', unidad: 'cajas', minimo: 5 },
  { nombre: 'Ibuprofeno 400mg', categoria: 'Medicamentos', unidad: 'cajas', minimo: 8 },
  { nombre: 'Amoxicilina 500mg', categoria: 'Medicamentos', unidad: 'cajas', minimo: 6 },
  { nombre: 'Suero fisiológico 500ml', categoria: 'Medicamentos', unidad: 'unidades', minimo: 25 },
  { nombre: 'Alcohol en gel', categoria: 'Soluciones antisépticas', unidad: 'litros', minimo: 3 },
  { nombre: 'Gasa estéril', categoria: 'Material de curación', unidad: 'unidades', minimo: 20 },
  { nombre: 'Vendas elásticas', categoria: 'Material de curación', unidad: 'unidades', minimo: 30 },
  { nombre: 'Guantes de látex', categoria: 'Insumos de bioseguridad', unidad: 'cajas', minimo: 10 },
  { nombre: 'Barbijos quirúrgicos', categoria: 'Insumos de bioseguridad', unidad: 'cajas', minimo: 10 },
  { nombre: 'Jeringas 5ml', categoria: 'Material quirúrgico', unidad: 'unidades', minimo: 50 },
];

// ── Organización (direcciones de ejemplo, ficticias) ───────────────────────
const DEPARTAMENTOS = [
  { nombre: 'La Paz', sucursales: [
    { nombre: 'Sucursal La Paz Centro', direccion: 'Av. 16 de Julio (El Prado) #1490, Zona Central' },
    { nombre: 'Sucursal El Alto', direccion: 'Av. Juan Pablo II #320, Ciudad Satélite' },
    { nombre: 'Sucursal Miraflores', direccion: 'Av. Busch #1125, Miraflores' },
  ] },
  { nombre: 'Santa Cruz', sucursales: [
    { nombre: 'Sucursal Santa Cruz Equipetrol', direccion: 'Av. San Martín #455, Equipetrol' },
    { nombre: 'Sucursal Santa Cruz Plan 3000', direccion: 'Av. Che Guevara #2210, Plan 3000' },
  ] },
  // Subdivisiones de Cochabamba: el mapa las agrupa bajo Cochabamba.
  { nombre: 'Cochabamba Norte', sucursales: [{ nombre: 'Sucursal Cochabamba Norte', direccion: 'Av. Villazón Km 2, zona Norte' }] },
  { nombre: 'Cochabamba Sur', sucursales: [{ nombre: 'Sucursal Cochabamba Sur', direccion: 'Av. Petrolera Km 4, zona Sur' }] },
  { nombre: 'Chuquisaca', sucursales: [{ nombre: 'Sucursal Sucre Centro', direccion: 'Calle Bolívar #702, Plaza 25 de Mayo' }] },
  { nombre: 'Potosí', sucursales: [{ nombre: 'Sucursal Potosí Centro', direccion: null }] }, // sin dirección: prueba el texto vacío
  { nombre: 'Oruro', sucursales: [{ nombre: 'Sucursal Oruro Centro', direccion: 'Calle Adolfo Mier #615' }] },
  { nombre: 'Tarija', sucursales: [{ nombre: 'Sucursal Tarija Centro', direccion: 'Calle Sucre #380, Zona Central' }] },
  { nombre: 'Beni', sucursales: [{ nombre: 'Sucursal Trinidad', direccion: 'Av. 6 de Agosto #150' }] },
  // Pando queda sin sucursales a propósito: en el mapa se ve gris ("Sin datos aún").
];

// ── Reportes: estado por mes [hace 2 meses, mes pasado, mes en curso] ──────
// 'devuelto' = rechazado por el supervisor: vuelve a borrador con comentario (así lo hace la API).
// null = esa sucursal todavía no cargó nada ese mes.
const REPORTES = [
  { sucursal: 'Sucursal La Paz Centro', estados: ['validado', 'validado', 'enviado'] },
  { sucursal: 'Sucursal El Alto', estados: ['validado', 'validado', 'borrador'] },
  { sucursal: 'Sucursal Miraflores', estados: ['validado', 'enviado', null] },
  { sucursal: 'Sucursal Santa Cruz Equipetrol', estados: ['validado', 'validado', 'borrador'] },
  { sucursal: 'Sucursal Santa Cruz Plan 3000', estados: ['validado', 'devuelto', null] },
  { sucursal: 'Sucursal Cochabamba Norte', estados: ['validado', 'validado', 'enviado'] },
  { sucursal: 'Sucursal Cochabamba Sur', estados: ['validado', 'enviado', null] },
  { sucursal: 'Sucursal Sucre Centro',   estados: ['validado', 'validado', null] },
];
const COMENTARIO_DEVUELTO = 'Los egresos de Guantes de látex no coinciden con el conteo físico. Revisa y vuelve a enviar.';

// Saldo final forzado en el mes en curso para probar alertas de stock bajo (por debajo del mínimo).
const SALDOS_BAJOS = [
  { sucursal: 'Sucursal La Paz Centro', insumo: 'Guantes de látex', saldo: 4 },
  { sucursal: 'Sucursal El Alto', insumo: 'Paracetamol 500mg', saldo: 2 },
  { sucursal: 'Sucursal Santa Cruz Equipetrol', insumo: 'Alcohol en gel', saldo: 1 },
  { sucursal: 'Sucursal Cochabamba Norte', insumo: 'Jeringas 5ml', saldo: 12 },
];

// ── Farmacia hospitalaria (opcional) ───────────────────────────────────────
const CODIGO_ALMACEN = 'ALM-001';
const LOTES_DEMO = [
  // [código de medicamento, nº de lote, días hasta vencer, existencia, mínimo]
  ['MED-001', 'DEMO-L001', -20, 40, 100],   // vencido
  ['MED-001', 'DEMO-L002', 400, 300, 100],  // normal
  ['MED-002', 'DEMO-L003', 25, 60, 80],     // vence en menos de 30 días
  ['MED-003', 'DEMO-L004', 200, 3, 50],     // stock bajo
  ['MED-004', 'DEMO-L005', 15, 120, 40],    // por vencer
  ['MED-005', 'DEMO-L006', 600, 500, 100],  // normal
];

// ── Utilidades ─────────────────────────────────────────────────────────────
/** Generador pseudoaleatorio determinista: los datos de prueba son siempre los mismos. */
function mulberry32(a) {
  return function rnd() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Los 3 últimos períodos [hace 2 meses, mes pasado, mes en curso] respecto de `hoy`. */
function periodos(hoy) {
  return [-2, -1, 0].map((d) => {
    const f = new Date(hoy.getFullYear(), hoy.getMonth() + d, 1);
    return { mes: f.getMonth() + 1, anio: f.getFullYear(), esActual: d === 0 };
  });
}

/**
 * Arma, sin tocar la base, todos los reportes con sus líneas. Cada línea cumple
 * saldoActual = saldoAnterior + ingresos - egresos y el saldo anterior de un mes es el
 * saldo actual del mes previo.
 */
function construirReportes(hoy = new Date()) {
  const pers = periodos(hoy);
  const movimientos = [];
  REPORTES.forEach((rep, si) => {
    let saldos = INSUMOS.map((ins, ii) => {
      const r = mulberry32(1000 + si * 37 + ii * 11)();
      return Math.round(ins.minimo * (2 + r * 4));
    });
    pers.forEach((per, pi) => {
      const lineas = INSUMOS.map((ins, ii) => {
        const rnd = mulberry32(5000 + si * 101 + ii * 17 + pi * 3);
        const anterior = saldos[ii];
        // Se repone un poco más de lo que se consume, así los saldos se mantienen sobre el mínimo
        // salvo en los casos forzados de SALDOS_BAJOS.
        let ingresos = rnd() < 0.15 ? 0 : Math.round(ins.minimo * (1 + rnd() * 1.5));
        let egresos = Math.round(Math.min(anterior + ingresos, ins.minimo * (0.6 + rnd() * 1.2)));
        const bajo = per.esActual && SALDOS_BAJOS.find((b) => b.sucursal === rep.sucursal && b.insumo === ins.nombre);
        if (bajo) {
          if (anterior >= bajo.saldo) { ingresos = 0; egresos = anterior - bajo.saldo; }
          else { ingresos = bajo.saldo - anterior; egresos = 0; }
        }
        const actual = anterior + ingresos - egresos;
        saldos[ii] = actual;
        return { insumo: ins.nombre, categoria: ins.categoria, saldoAnterior: anterior, ingresos, egresos, saldoActual: actual };
      });
      const estado = rep.estados[pi];
      if (!estado) return;
      const enviado = estado === 'enviado' || estado === 'validado';
      const fechaEnvio = enviado
        ? (per.esActual ? new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 14, 0)) : new Date(Date.UTC(per.anio, per.mes, 2, 14, 0)))
        : null;
      movimientos.push({
        sucursal: rep.sucursal, mes: per.mes, anio: per.anio,
        estado: estado === 'devuelto' ? 'borrador' : estado,
        comentarioRechazo: estado === 'devuelto' ? COMENTARIO_DEVUELTO : null,
        fechaEnvio,
        validado: estado === 'validado',
        validadoEn: estado === 'validado' ? new Date(Date.UTC(per.anio, per.mes, 4, 16, 0)) : null,
        creadoEn: per.esActual ? hoy : new Date(Date.UTC(per.anio, per.mes - 1, 20, 15, 0)),
        lineas,
      });
    });
  });
  return movimientos;
}

const idsPorNombre = (filas) => new Map(filas.map((f) => [f.nombre, f.id]));

const argumento = (nombre) => {
  const pref = `--${nombre}=`;
  const a = process.argv.find((x) => x.startsWith(pref));
  return a ? a.slice(pref.length).trim() : null;
};

/** Busca un usuario existente por login; falla con un mensaje claro si no existe. */
async function usuarioPorLogin(prisma, login) {
  const u = await prisma.usuario.findUnique({ where: { usuario: login } });
  if (!u) throw new Error(`No existe el usuario "${login}" en Integra.`);
  return u;
}

/** Usuarios EXISTENTES a los que se asignan los reportes de prueba. No se crea ninguno. */
async function resolverUsuarios(prisma, { usuario = null, validador = null } = {}) {
  const primero = (rolId) => prisma.usuario.findFirst({ where: { rolId, estado: 'activo' }, orderBy: { id: 'asc' } });
  const admin = await primero(ROL_ADMIN);
  const creador = usuario ? await usuarioPorLogin(prisma, usuario) : ((await primero(ROL_SUPERVISOR)) || admin);
  const validadorU = validador ? await usuarioPorLogin(prisma, validador) : (admin || creador);
  if (!creador || !validadorU) {
    throw new Error('No hay usuarios activos con rol administrador (1) o supervisor (13). Crea uno o indica --usuario=<login>.');
  }
  return { creador, validador: validadorU };
}

// ── Aplicar ────────────────────────────────────────────────────────────────
async function aplicar(prisma, hoy = new Date(), log = console.log, opciones = {}) {
  const { creador, validador } = await resolverUsuarios(prisma, opciones);
  log(`Reportes a nombre de ${creador.usuario}; validados por ${validador.usuario}.`);

  // Organización: se crea lo que falte (las sucursales llevan el sufijo "(Demo)"); lo existente no se modifica.
  const sucursalId = new Map();
  for (const d of DEPARTAMENTOS) {
    const dep = await prisma.farmadocDepartamento.upsert({ where: { nombre: d.nombre }, update: {}, create: { nombre: d.nombre } });
    for (const s of d.sucursales) {
      const nombreDemo = `${s.nombre}${SUFIJO_DEMO}`;
      const fila = await prisma.farmadocSucursal.upsert({
        where: { nombre_departamentoId: { nombre: nombreDemo, departamentoId: dep.id } },
        update: {},
        create: { nombre: nombreDemo, direccion: s.direccion, departamentoId: dep.id },
      });
      sucursalId.set(s.nombre, fila.id);
    }
  }
  log(`Organización: ${DEPARTAMENTOS.length} departamentos, ${sucursalId.size} sucursales.`);

  // Catálogo
  const categoriaId = new Map();
  for (const nombre of CATEGORIAS) {
    const c = await prisma.farmadocCategoria.upsert({ where: { nombre }, update: {}, create: { nombre } });
    categoriaId.set(nombre, c.id);
  }
  const insumoId = new Map();
  for (const i of INSUMOS) {
    const catId = categoriaId.get(i.categoria);
    const fila = await prisma.farmadocInsumo.upsert({
      where: { nombre_categoriaId: { nombre: i.nombre, categoriaId: catId } },
      update: {},
      create: { nombre: i.nombre, categoriaId: catId, unidadMedida: i.unidad, stockMinimo: i.minimo },
    });
    insumoId.set(i.nombre, fila.id);
  }
  log(`Catálogo: ${categoriaId.size} categorías, ${insumoId.size} insumos.`);

  // Reportes mensuales
  const movId = new Map();
  let creados = 0;
  for (const m of construirReportes(hoy)) {
    const sId = sucursalId.get(m.sucursal);
    const clave = { sucursalId_mes_anio: { sucursalId: sId, mes: m.mes, anio: m.anio } };
    const datos = {
      creadoPorId: creador.id, estado: m.estado, comentarioRechazo: m.comentarioRechazo,
      fechaEnvio: m.fechaEnvio, validadoPorId: m.validado ? validador.id : null, validadoEn: m.validadoEn,
    };
    const mov = await prisma.farmadocMovimiento.upsert({
      where: clave, update: datos, create: { sucursalId: sId, mes: m.mes, anio: m.anio, creadoEn: m.creadoEn, ...datos },
    });
    movId.set(`${m.sucursal}|${m.mes}|${m.anio}`, mov.id);
    for (const l of m.lineas) {
      const v = { saldoAnterior: l.saldoAnterior, ingresos: l.ingresos, egresos: l.egresos, saldoActual: l.saldoActual };
      await prisma.farmadocMovimientoLinea.upsert({
        where: { movimientoId_insumoId: { movimientoId: mov.id, insumoId: insumoId.get(l.insumo) } },
        update: v, create: { movimientoId: mov.id, insumoId: insumoId.get(l.insumo), ...v },
      });
    }
    creados += 1;
  }
  log(`Reportes mensuales: ${creados} creados/actualizados.`);

  await notificaciones(prisma, hoy, { creador, validador }, movId);
  await farmaciaHospitalaria(prisma, hoy, log);
}

async function notificaciones(prisma, hoy, { creador, validador }, movId) {
  const mes = hoy.getMonth() + 1;
  const anio = hoy.getFullYear();
  const pers = periodos(hoy);
  const pasado = pers[1];
  const devuelto = movId.get(`Sucursal Santa Cruz Plan 3000|${pasado.mes}|${pasado.anio}`);
  const lista = [
    { usuario: validador, tipo: 'demo_pendientes', mes, anio, mensaje: 'Hay reportes enviados pendientes de validar.', url: '/farmacia/validar' },
    { usuario: creador, tipo: 'demo_recordatorio', mes, anio, mensaje: 'Recuerda cerrar y enviar el reporte del mes antes del último día.', url: '/farmacia/movimiento-mensual' },
    { usuario: creador, tipo: 'demo_devuelto', mes: pasado.mes, anio: pasado.anio, mensaje: 'Un reporte fue devuelto con comentarios. Revísalo y vuelve a enviarlo.', url: devuelto ? `/farmacia/historial/${devuelto}` : '/farmacia/historial' },
  ];
  for (const n of lista) {
    const uid = n.usuario.id;
    const clave = { usuarioId_tipo_periodoMes_periodoAnio: { usuarioId: uid, tipo: n.tipo, periodoMes: n.mes, periodoAnio: n.anio } };
    const datos = { mensaje: n.mensaje, urlDestino: n.url, leida: false };
    await prisma.farmadocNotificacion.upsert({
      where: clave, update: datos, create: { usuarioId: uid, tipo: n.tipo, periodoMes: n.mes, periodoAnio: n.anio, ...datos },
    });
  }
}

/** Lotes de ejemplo en Almacén Central. Si no hay almacén o medicamentos (falta `npm run seed`), se omite. */
async function farmaciaHospitalaria(prisma, hoy, log) {
  const almacen = await prisma.almacen.findUnique({ where: { codigo: CODIGO_ALMACEN } });
  const medicamentos = await prisma.medicamento.findMany({ where: { codigo: { in: [...new Set(LOTES_DEMO.map((l) => l[0]))] } } });
  if (!almacen || !medicamentos.length) {
    log(`Farmacia hospitalaria: omitida (no hay almacén ${CODIGO_ALMACEN} o medicamentos MED-00x; corre "npm run seed").`);
    return;
  }
  const medPorCodigo = new Map(medicamentos.map((m) => [m.codigo, m]));
  const proveedor = await prisma.proveedor.upsert({
    where: { nombre: 'Distribuidora Demo S.R.L.' }, update: {},
    create: { nombre: 'Distribuidora Demo S.R.L.', direccion: 'Av. Industrial #100', telefono: '2-200000', correo: 'ventas@demo.test' },
  });
  let n = 0;
  for (const [codigo, lote, dias, existencia, minimo] of LOTES_DEMO) {
    const med = medPorCodigo.get(codigo);
    if (!med) continue;
    const vence = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + dias));
    const l = await prisma.loteAlmacen.upsert({
      where: { almacenId_medicamentoId_lote: { almacenId: almacen.id, medicamentoId: med.id, lote } },
      update: { existencia, fechaVencimiento: vence },
      create: {
        almacenId: almacen.id, medicamentoId: med.id, proveedorId: proveedor.id, lote,
        cantidadInicial: Math.max(existencia, 100), existencia, costoUnitario: 2.5, fechaVencimiento: vence, ubicacionRack: 'A-01',
      },
    });
    const yaHay = await prisma.movimientoAlmacen.findFirst({ where: { loteId: l.id, documento: `${PREFIJO_DOC}${lote}` } });
    if (!yaHay) {
      await prisma.movimientoAlmacen.create({
        data: {
          almacenId: almacen.id, medicamentoId: med.id, loteId: l.id, tipo: 'ingreso', cantidad: l.cantidadInicial,
          saldoLote: l.cantidadInicial, documento: `${PREFIJO_DOC}${lote}`, usuario: 'Datos de prueba', observaciones: 'Ingreso inicial de demostración',
        },
      });
    }
    await prisma.stockMinimoAlmacen.upsert({
      where: { almacenId_medicamentoId: { almacenId: almacen.id, medicamentoId: med.id } },
      update: { minimo }, create: { almacenId: almacen.id, medicamentoId: med.id, minimo },
    });
    n += 1;
  }
  log(`Farmacia hospitalaria: ${n} lotes de ejemplo en ${almacen.nombre}.`);
}

// ── Quitar ─────────────────────────────────────────────────────────────────
async function quitar(prisma, log = console.log) {
  const sucursales = await prisma.farmadocSucursal.findMany({ where: { nombre: { endsWith: SUFIJO_DEMO } }, select: { id: true } });
  const ids = sucursales.map((s) => s.id);
  const mov = await prisma.farmadocMovimiento.deleteMany({ where: { sucursalId: { in: ids } } }); // las líneas caen por cascada
  const not = await prisma.farmadocNotificacion.deleteMany({ where: { tipo: { startsWith: 'demo_' } } });
  // Si algún usuario real quedó asignado a una sucursal de prueba, se le quita la asignación.
  await prisma.farmadocPerfil.updateMany({ where: { sucursalId: { in: ids } }, data: { sucursalId: null } });
  const suc = await prisma.farmadocSucursal.deleteMany({ where: { id: { in: ids } } });
  log(`Quitados: ${suc.count} sucursales (Demo), ${mov.count} reportes, ${not.count} notificaciones.`);
  try {
    const movAlm = await prisma.movimientoAlmacen.deleteMany({ where: { documento: { startsWith: PREFIJO_DOC } } });
    const lotes = await prisma.loteAlmacen.deleteMany({ where: { lote: { startsWith: PREFIJO_DOC } } });
    log(`Quitados: ${lotes.count} lotes de prueba y ${movAlm.count} movimientos de almacén.`);
  } catch (e) {
    log(`No se pudieron quitar todos los lotes de prueba (¿ya tienen bajas o transferencias?): ${e.message}`);
  }
  log('Los departamentos, el catálogo de insumos y los usuarios no se tocan: pueden estar en uso por datos reales.');
}

async function main() {
  const prisma = require('../src/config/prisma-client');
  try {
    if (process.argv.includes('--quitar')) await quitar(prisma);
    else {
      await aplicar(prisma, new Date(), console.log, { usuario: argumento('usuario'), validador: argumento('validador') });
      console.log('\nListo. Entra con un usuario que tenga acceso a Farmacia y abre Inicio (mapa).');
    }
  } finally {
    await prisma.$disconnect();
  }
}

module.exports = { aplicar, quitar, construirReportes, periodos, resolverUsuarios, REPORTES, INSUMOS, DEPARTAMENTOS, SUFIJO_DEMO };

if (require.main === module) {
  main().catch((e) => { console.error(e); process.exitCode = 1; });
}
