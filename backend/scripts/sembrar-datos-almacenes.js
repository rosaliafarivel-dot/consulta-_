require('dotenv').config();
/**
 * Datos de prueba del módulo Almacenes: proveedores, stock por lote, kardex, mínimos,
 * transferencias en todos los estados y bajas. NO borra nada: solo agrega, y se
 * detiene si ya hay lotes cargados (usa --forzar para agregar de todos modos).
 *
 * Usa los servicios reales, así que stock, kardex y transferencias quedan coherentes.
 *
 *   npm run seed:almacenes
 *   npm run seed:almacenes -- --forzar
 */
const prisma = require('../src/config/prisma-client');
const stock = require('../src/modules/almacenes/stock.service');
const transferencias = require('../src/modules/almacenes/transferencias.service');
const bajas = require('../src/modules/almacenes/bajas.service');

const FORZAR = process.argv.includes('--forzar');

const MEDICAMENTOS_EXTRA = [
  { codigo: 'MED-009', nombreComercial: 'Ceftriaxona 1g', principioActivo: 'Ceftriaxona', concentracion: '1g', formaFarmaceutica: 'ampolla', viaAdministracion: 'IV/IM', grupoTerapeutico: 'antibiótico' },
  { codigo: 'MED-010', nombreComercial: 'Losartán 50mg', principioActivo: 'Losartán', concentracion: '50mg', formaFarmaceutica: 'tableta', viaAdministracion: 'oral', grupoTerapeutico: 'antihipertensivo' },
  { codigo: 'MED-011', nombreComercial: 'Suero Fisiológico 0.9% 500ml', principioActivo: 'Cloruro de sodio', concentracion: '0.9%', formaFarmaceutica: 'solución', viaAdministracion: 'IV', grupoTerapeutico: 'soluciones' },
  { codigo: 'MED-012', nombreComercial: 'Dexametasona 4mg/ml', principioActivo: 'Dexametasona', concentracion: '4mg/ml', formaFarmaceutica: 'ampolla', viaAdministracion: 'IV/IM', grupoTerapeutico: 'corticoide' },
  { codigo: 'MED-013', nombreComercial: 'Ranitidina 150mg', principioActivo: 'Ranitidina', concentracion: '150mg', formaFarmaceutica: 'tableta', viaAdministracion: 'oral', grupoTerapeutico: 'gastroprotector' },
  { codigo: 'MED-014', nombreComercial: 'Loratadina 10mg', principioActivo: 'Loratadina', concentracion: '10mg', formaFarmaceutica: 'tableta', viaAdministracion: 'oral', grupoTerapeutico: 'antihistamínico' },
  { codigo: 'MED-015', nombreComercial: 'Atorvastatina 20mg', principioActivo: 'Atorvastatina', concentracion: '20mg', formaFarmaceutica: 'tableta', viaAdministracion: 'oral', grupoTerapeutico: 'hipolipemiante' },
  { codigo: 'MED-016', nombreComercial: 'Lidocaína 2% 20ml', principioActivo: 'Lidocaína', concentracion: '2%', formaFarmaceutica: 'ampolla', viaAdministracion: 'infiltración', grupoTerapeutico: 'anestésico' },
];

const PROVEEDORES = [
  { nombre: 'Droguería Boliviana S.R.L.', direccion: 'Av. Camacho 1245, La Paz', telefono: '2-2201122', correo: 'ventas@drogueriaboliviana.bo' },
  { nombre: 'Farmacorp S.A.', direccion: 'Av. 6 de Agosto 2190, La Paz', telefono: '2-2433300', correo: 'pedidos@farmacorp.bo' },
  { nombre: 'Inti Laboratorios', direccion: 'Calle Comercio 890, Cochabamba', telefono: '4-4112233', correo: 'contacto@intilab.bo' },
  { nombre: 'Distribuidora Médica Andina', direccion: 'Sopocachi, Calle Rosendo Gutiérrez 320', telefono: '2-2412345', correo: 'info@medandina.bo' },
  { nombre: 'Bagó Bolivia', direccion: 'Av. Arce 2631, La Paz', telefono: '2-2440011', correo: 'bolivia@bago.com' },
  { nombre: 'Insumos Hospitalarios del Sur', direccion: 'Av. Busch 455, Sucre', telefono: '4-6441122', correo: '' },
];

const dias = (n) => {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
};

const idDe = (t) => t.trc_id ?? t.id;

async function main() {
  const result = await prisma.$queryRawUnsafe("SELECT current_database() AS base");
  const base = result[0].base;
  if (base !== "integra") throw new Error(`Se esperaba la base integra; conexión actual: ${base}. No se modificó la base.`);
  const lotesExistentes = await prisma.loteAlmacen.count();
  if (lotesExistentes > 0 && !FORZAR) {
    console.log(`Ya hay ${lotesExistentes} lotes cargados: no se agregan datos de prueba (usa --forzar para agregar de todos modos).`);
    return;
  }

  const almacenes = await prisma.almacen.findMany({ where: { id: { in: [1, 2, 3, 4, 5] } } });
  if (almacenes.length < 5) {
    throw new Error('Faltan los almacenes base (ids 1 al 5). Carga primero los catálogos con el seed del sistema (npm run seed).');
  }
  const admin = (await prisma.usuario.findFirst({ where: { rolId: 1 }, orderBy: { id: 'asc' } }))
    || (await prisma.usuario.findFirst({ orderBy: { id: 'asc' } }));
  const usuarioId = admin ? admin.id : null;
  const usuario = await stock.nombreUsuario(usuarioId);

  // ── Catálogos ──────────────────────────────────────────────────
  for (const m of MEDICAMENTOS_EXTRA) {
    await prisma.medicamento.upsert({ where: { codigo: m.codigo }, update: {}, create: { ...m, estado: 'activo' } });
  }
  const proveedores = [];
  for (const p of PROVEEDORES) {
    proveedores.push(await prisma.proveedor.upsert({ where: { nombre: p.nombre }, update: {}, create: p }));
  }
  const meds = await prisma.medicamento.findMany({ orderBy: { id: 'asc' } });
  const porCodigo = Object.fromEntries(meds.map((m) => [m.codigo, m.id]));
  const med = (n) => {
    const codigo = `MED-${String(n).padStart(3, '0')}`;
    if (!porCodigo[codigo]) throw new Error(`No existe el medicamento ${codigo}`);
    return porCodigo[codigo];
  };

  // ── Ingresos al Almacén Central (lotes, con casos de vencimiento) ──
  // [medicamento, lote, cantidad, días al vencimiento, costo, proveedor(idx), rack]
  const lotes = [
    [1, 'PAR-2601', 1200, 540, 0.35, 0, 'A-01'], [1, 'PAR-2509', 300, 45, 0.33, 0, 'A-01'],
    [2, 'IBU-2602', 800, 480, 0.55, 1, 'A-02'], [2, 'IBU-2511', 150, 25, 0.5, 1, 'A-02'],
    [3, 'AMX-2603', 600, 400, 0.9, 2, 'A-03'], [3, 'AMX-2412', 80, -20, 0.85, 2, 'A-03'], // vencido
    [4, 'MET-2601', 700, 600, 0.4, 3, 'B-01'],
    [5, 'ENA-2602', 500, 520, 0.3, 3, 'B-02'], [5, 'ENA-2510', 120, 55, 0.28, 3, 'B-02'],
    [6, 'OME-2601', 900, 450, 0.45, 1, 'B-03'],
    [7, 'SAL-2603', 90, 380, 28.5, 4, 'C-01'],
    [8, 'DIC-2602', 60, 300, 3.2, 4, 'C-02'], // poco stock: aparece en Reposición
    [9, 'CEF-2601', 400, 360, 12.0, 0, 'C-03'], [9, 'CEF-2508', 40, 10, 11.5, 0, 'C-03'],
    [10, 'LOS-2602', 650, 500, 0.6, 2, 'B-04'],
    [11, 'SSF-2603', 300, 270, 6.5, 5, 'D-01'],
    [12, 'DEX-2601', 250, 330, 2.8, 4, 'C-04'],
    [13, 'RAN-2602', 450, 420, 0.25, 3, 'B-05'],
    [14, 'LOR-2601', 520, 560, 0.3, 1, 'B-06'],
    [15, 'ATO-2603', 380, 480, 1.1, 2, 'B-07'],
    [16, 'LID-2602', 70, 300, 4.5, 4, 'C-05'],
  ];
  await prisma.$transaction(async (tx) => {
    let n = 1;
    for (const [m, lote, cantidad, venceEn, costo, prv, rack] of lotes) {
      await stock.ingresarLote(tx, {
        almacenId: 1, medicamentoId: med(m), lote, cantidad, fechaVencimiento: dias(venceEn),
        fechaFabricacion: dias(venceEn - 730), costoUnitario: costo, ubicacionRack: rack,
        proveedorId: proveedores[prv].id, tipo: 'ingreso',
        documento: `ING-DEMO-${String(n).padStart(3, '0')}`, usuario, observaciones: 'compra',
      });
      n += 1;
    }
  }, { timeout: 60000 });
  console.log(`Lotes ingresados al Almacén Central: ${lotes.length}`);

  // ── Transferencias en todos los estados ────────────────────────
  const T = (origen, destino, items, observaciones, extra = {}) => transferencias.crear({
    almacenOrigenId: origen, almacenDestinoId: destino, observaciones,
    items: items.map(([m, cantidad]) => ({ medicamentoId: med(m), cantidad })), usuarioId, ...extra,
  });

  // Completadas (directas): reponen quirófano, UTI, ala pediátrica y dispensación.
  await T(1, 2, [[16, 30], [11, 60], [12, 40], [9, 80]], 'Reposición semanal de quirófano', { directa: true });
  await T(1, 3, [[11, 120], [12, 60], [9, 100], [1, 200]], 'Reposición UTI', { directa: true });
  await T(1, 4, [[1, 300], [2, 150], [3, 100], [7, 20]], 'Stock ala pediátrica', { directa: true });
  await T(1, 5, [[1, 400], [2, 250], [4, 200], [5, 150], [6, 200], [10, 180], [13, 120], [14, 150]], 'Dispensación externa: carga inicial', { directa: true });

  // Completada con faltante (se recibió menos de lo despachado).
  const faltante = await T(1, 3, [[2, 100], [6, 120]], 'Reposición UTI con faltante');
  await transferencias.despachar(idDe(faltante), usuarioId);
  const lineas = await prisma.transferenciaDetalle.findMany({ where: { cabeceraId: idDe(faltante) }, orderBy: { id: 'asc' } });
  await transferencias.recibir(idDe(faltante), [{ trt_id: lineas[0].id, cantidad: Math.max(0, lineas[0].cantidad - Math.min(15, lineas[0].cantidad)) }], usuarioId);

  // En tránsito.
  const t1 = await T(1, 2, [[1, 100], [15, 60]], 'Pedido urgente de quirófano');
  await transferencias.despachar(idDe(t1), usuarioId);
  const t2 = await T(1, 4, [[14, 80], [13, 60], [10, 90]], 'Reposición ala pediátrica');
  await transferencias.despachar(idDe(t2), usuarioId);

  // Pendientes.
  await T(1, 3, [[11, 80], [16, 20]], 'Solicitud de UTI (pendiente de despacho)');
  await T(1, 5, [[1, 250], [2, 100], [5, 100]], 'Solicitud de dispensación externa');
  await T(1, 2, [[12, 30]], 'Solicitud de quirófano');

  // Anuladas (una pendiente y una en tránsito: esta devuelve el stock al origen).
  const a1 = await T(1, 4, [[4, 50]], 'Pedido duplicado');
  await transferencias.anular(idDe(a1), 'Pedido duplicado por error de digitación', usuarioId);
  const a2 = await T(1, 3, [[15, 40]], 'Pedido a UTI');
  await transferencias.despachar(idDe(a2), usuarioId);
  await transferencias.anular(idDe(a2), 'UTI ya no necesita el insumo', usuarioId);
  console.log('Transferencias creadas: 4 directas, 1 con faltante, 2 en tránsito, 3 pendientes, 2 anuladas');

  // ── Stock mínimo (varios quedan bajo el mínimo para ver Reposición) ──
  const minimos = [
    [1, 8, 150, 400], [1, 16, 100, 300], [1, 7, 120, 300], [1, 1, 400, 1500], [1, 2, 300, 1000],
    [1, 9, 200, 500], [1, 11, 150, 400],
    [2, 16, 40, 100], [2, 11, 50, 150],
    [3, 11, 80, 250], [3, 12, 40, 120],
    [5, 1, 300, 800], [5, 4, 150, 400],
  ];
  for (const [almacenId, m, minimo, maximo] of minimos) {
    await stock.guardarMinimo({ almacenId, medicamentoId: med(m), minimo, maximo });
  }
  console.log(`Stocks mínimos definidos: ${minimos.length}`);

  // ── Bajas ──────────────────────────────────────────────────────
  await bajas.crear({ almacenId: 1, incluirVencidos: true, observaciones: 'Baja de lotes vencidos del trimestre', usuarioId });
  const deterioro = await prisma.loteAlmacen.findFirst({ where: { almacenId: 1, medicamentoId: med(9), lote: 'CEF-2601' } });
  await bajas.crear({
    almacenId: 1, motivo: 'deterioro', observaciones: 'Cadena de frío interrumpida durante un corte de energía',
    items: [{ loteId: deterioro.id, cantidad: 12 }], usuarioId,
  });
  console.log('Bajas registradas: 2');

  console.log('Datos de prueba de Almacenes listos.');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
