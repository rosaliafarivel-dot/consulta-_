const { parsearDump, planificar, aplicar } = require('./migrar-nsiaf');

describe('migrar-nsiaf.parsearDump', () => {
  it('lee varias filas con cadenas escapadas, NULL, decimales y paréntesis/comas dentro del texto', () => {
    const sql = `
      INSERT INTO \`meds\` (\`MED_ID\`, \`MED_NAME\`, \`MED_PRICE\`, \`MED_EXPIRATION\`, \`NOTA\`) VALUES
      (1, 'Dolo 650 MG', 1.00, '2027-12-31', 'analgésico (fiebre), dolor'),
      (2, 'O\\'Neil ''forte''', 2.50, NULL, 'línea1\\nlínea2');
      INSERT INTO \`suppliers\` (\`SUP_ID\`, \`SUP_PHNO\`) VALUES (7, 8745632145);
    `;
    const t = parsearDump(sql);
    expect(t.meds).toEqual([
      { med_id: 1, med_name: 'Dolo 650 MG', med_price: 1, med_expiration: '2027-12-31', nota: 'analgésico (fiebre), dolor' },
      { med_id: 2, med_name: "O'Neil 'forte'", med_price: 2.5, med_expiration: null, nota: 'línea1\nlínea2' },
    ]);
    expect(t.suppliers).toEqual([{ sup_id: 7, sup_phno: 8745632145 }]);
  });

  it('falla con un mensaje claro si una cadena queda sin cerrar', () => {
    expect(() => parsearDump("INSERT INTO `t` (`a`) VALUES ('sin cerrar")).toThrow(/sin cerrar/);
  });
});

describe('migrar-nsiaf.planificar', () => {
  const dump = () => ({
    warehouses: [{ id: 1, code: 'ALM-CEN', name: 'Almacén Central', type: 'Central', address: 'Calle 1', status: 1 }],
    suppliers: [{ sup_id: 10, sup_name: 'ABC Pharma', sup_add: 'x', sup_phno: 123, sup_mail: 'a@b.com' }],
    meds: [
      { med_id: 100, warehouse_id: 1, med_code: 100, med_name: 'Dolo 650 MG', med_concen: '650 mg', med_qty: 555, category: 'Tablet', med_price: 1, med_expiration: '2027-12-31', med_lote: 'LOT-100', location_rack: 'rack 6' },
      { med_id: 101, warehouse_id: 1, med_code: 101, med_name: 'Livogen', med_concen: 'Standard', med_qty: 13, category: 'Capsule', med_price: 5, med_expiration: '2027-12-31', med_lote: 'LOT-101', location_rack: 'rack 3' },
      { med_id: 102, warehouse_id: 1, med_code: 102, med_name: 'Sin datos', med_concen: '', med_qty: 5, category: null, med_price: 1, med_expiration: null, med_lote: '', location_rack: null },
    ],
    purchase: [
      { p_id: 1, sup_id: 10, med_id: 100, warehouse_id: 1, p_qty: 200, remaining_qty: 150, p_cost: 1500, pur_date: '2026-01-01', mfg_date: '2025-01-01', exp_date: '2028-01-01' },
      { p_id: 2, sup_id: 10, med_id: 100, warehouse_id: 1, p_qty: 50, remaining_qty: 0, p_cost: 1, pur_date: '2026-01-01', mfg_date: '2025-01-01', exp_date: '2028-01-01' },
    ],
  });
  const vacio = { almacenes: [], medicamentos: [], proveedores: [] };

  it('usa la suma de lotes como stock, salta lotes agotados y abre lote desde meds solo si no hay compras', () => {
    const plan = planificar(dump(), vacio);
    expect(plan.lotes.map((l) => [l.lote, l.existencia, l.origen])).toEqual([['OC-1', 150, 'compra'], ['LOT-101', 13, 'meds']]);
    expect(plan.descuadres).toEqual([{ phpMedId: 100, nombre: 'Dolo 650 MG', medQty: 555, sumaLotes: 150, diferencia: -405 }]);
  });

  it('avisa (sin migrar) del medicamento sin compras ni vencimiento', () => {
    const plan = planificar(dump(), vacio);
    expect(plan.advertencias.some((w) => w.includes('Sin datos') || w.includes('102'))).toBe(true);
    expect(plan.lotes.find((l) => l.phpMedId === 102)).toBeUndefined();
  });

  it('empareja almacén por código, medicamento por nombre y proveedor por nombre; crea lo demás', () => {
    const plan = planificar(dump(), {
      almacenes: [{ id: 9, codigo: 'alm-cen' }],
      medicamentos: [{ id: 3, codigo: 'MED-003', nombreComercial: 'dolo 650 mg' }],
      proveedores: [{ id: 5, nombre: 'ABC PHARMA' }],
    });
    expect(plan.almacenes[0]).toMatchObject({ accion: 'usar', integraId: 9 });
    expect(plan.medicamentos.map((m) => m.accion)).toEqual(['usar', 'crear', 'crear']);
    expect(plan.proveedores[0]).toMatchObject({ accion: 'usar', integraId: 5 });
  });

  it('--mapa-almacenes manda sobre el código, y --costo total divide por la cantidad', () => {
    const plan = planificar(dump(), { ...vacio, almacenes: [{ id: 9, codigo: 'ALM-CEN' }, { id: 4, codigo: 'OTRO' }] }, { costo: 'total', mapaAlmacenes: { 1: 4 } });
    expect(plan.almacenes[0].integraId).toBe(4);
    expect(plan.lotes[0].costoUnitario).toBe(7.5); // 1500 / 200
  });

  it('resume los costos sospechosos en una sola advertencia', () => {
    const plan = planificar(dump(), vacio);
    expect(plan.advertencias.filter((w) => w.includes('--costo total'))).toHaveLength(1);
  });
});

describe('migrar-nsiaf: lotes creados por transferencias y su historial', () => {
  const base = () => ({
    warehouses: [
      { id: 1, code: 'A1', name: 'Central', type: 'Central', address: null, status: 1 },
      { id: 2, code: 'A2', name: 'UTI', type: 'UTI', address: null, status: 1 },
    ],
    suppliers: [],
    meds: [{ med_id: 100, warehouse_id: 1, med_code: 100, med_name: 'M', med_concen: '', med_qty: 0, category: 'Tablet', med_price: 1 }],
    purchase: [
      { id: 7, p_id: 1004, sup_id: 0, med_id: 100, warehouse_id: 1, p_qty: 250, remaining_qty: 200, p_cost: 5, pur_date: '2026-01-01', mfg_date: '2025-01-01', exp_date: '2028-01-01' },
      // dos lotes creados por transferencias: p_id = 0 en ambos (antes colisionaban en "OC-0")
      { id: 11, p_id: 0, sup_id: 0, med_id: 100, warehouse_id: 2, p_qty: 12, remaining_qty: 12, p_cost: 5, pur_date: '2026-04-06', mfg_date: '2025-01-01', exp_date: '2028-01-01' },
      { id: 12, p_id: 0, sup_id: 0, med_id: 100, warehouse_id: 2, p_qty: 30, remaining_qty: 30, p_cost: 5, pur_date: '2026-04-07', mfg_date: '2025-01-01', exp_date: '2028-01-01' },
    ],
    transfers: [
      { id: 1, transfer_date: '2026-04-06 14:49:04', user_id: 0, from_warehouse_id: 1, to_warehouse_id: 2, notes: 'a' },
      { id: 2, transfer_date: '2026-04-07 10:00:00', user_id: 0, from_warehouse_id: 1, to_warehouse_id: 2, notes: 'b' },
      { id: 3, transfer_date: '2026-04-08 10:00:00', user_id: 0, from_warehouse_id: 1, to_warehouse_id: 2, notes: 'prueba rota' },
    ],
    transfer_items: [
      { id: 1, transfer_id: 1, source_lot_id: 1004, med_id: 100, quantity: 12, price: 5 },
      { id: 2, transfer_id: 2, source_lot_id: 1004, med_id: 100, quantity: 30, price: 5 },
      { id: 3, transfer_id: 3, source_lot_id: 0, med_id: 100, quantity: 6, price: 5 },
    ],
  });
  const vacio = { almacenes: [], medicamentos: [], proveedores: [] };

  it('da a cada lote con p_id = 0 un código propio (por id de fila) para que no se pisen', () => {
    const plan = planificar(base(), vacio);
    const codigos = plan.lotes.map((l) => l.lote);
    expect(codigos).toEqual(['OC-1004', 'TRF-L11', 'TRF-L12']);
    expect(new Set(codigos).size).toBe(codigos.length);
  });

  it('liga cada transferencia con su lote de origen (por orden) y su lote creado en destino (por cantidad)', () => {
    const plan = planificar(base(), vacio);
    const [t1, t2] = plan.transferencias;
    expect(t1).toMatchObject({ codigo: 'TRF-NSIAF-00001', fecha: '2026-04-06T14:49:04Z', observaciones: 'a' });
    expect(t1.detalles[0]).toMatchObject({ cantidad: 12, loteOrigen: 'OC-1004', loteDestino: 'TRF-L11' });
    expect(t2.detalles[0]).toMatchObject({ cantidad: 30, loteOrigen: 'OC-1004', loteDestino: 'TRF-L12' });
  });

  it('migra igual, sin lote, un renglón cuyo origen no se puede identificar, y lo avisa', () => {
    const plan = planificar(base(), vacio);
    expect(plan.transferencias).toHaveLength(3);
    expect(plan.transferencias[2].detalles[0]).toMatchObject({ cantidad: 6, loteOrigen: null, loteDestino: null });
    expect(plan.advertencias.some((w) => w.includes('no se pudieron ligar'))).toBe(true);
  });
});

describe('migrar-nsiaf.aplicar', () => {
  const crearTx = () => {
    const tx = {
      almacen: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 50 }) },
      proveedor: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 60 }) },
      medicamento: { findUnique: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValueOnce({ id: 70 }).mockResolvedValueOnce({ id: 71 }).mockResolvedValue({ id: 72 }) },
      loteAlmacen: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 80 }) },
      movimientoAlmacen: { create: jest.fn().mockResolvedValue({}) },
    };
    return { tx, prisma: { $transaction: (fn) => fn(tx) } };
  };
  const armarPlan = () => planificar({
    warehouses: [{ id: 1, code: 'A', name: 'A', type: 'Central', address: null, status: 1 }],
    suppliers: [{ sup_id: 10, sup_name: 'P', sup_add: '', sup_phno: null, sup_mail: '' }],
    meds: [{ med_id: 100, warehouse_id: 1, med_code: 100, med_name: 'M', med_concen: '', med_qty: 0, category: 'Tablet', med_price: 1 }],
    purchase: [{ p_id: 1, sup_id: 10, med_id: 100, warehouse_id: 1, p_qty: 10, remaining_qty: 10, p_cost: 2, pur_date: '2026-01-01', mfg_date: '2025-01-01', exp_date: '2028-01-01' }],
  }, { almacenes: [], medicamentos: [], proveedores: [] });

  it('crea lo faltante, el lote con su saldo y un movimiento de saldo inicial', async () => {
    const { tx, prisma } = crearTx();
    const r = await aplicar(prisma, armarPlan());
    expect(r).toMatchObject({ almacenes: 1, proveedores: 1, medicamentos: 1, lotes: 1, unidades: 10, lotesOmitidos: 0 });
    expect(tx.loteAlmacen.create.mock.calls[0][0].data).toMatchObject({ almacenId: 50, medicamentoId: 70, proveedorId: 60, lote: 'OC-1', existencia: 10, costoUnitario: 2 });
    expect(tx.movimientoAlmacen.create.mock.calls[0][0].data).toMatchObject({ tipo: 'ingreso', cantidad: 10, saldoLote: 10, loteId: 80 });
  });

  it('es idempotente: un lote que ya existe se omite y no genera movimiento', async () => {
    const { tx, prisma } = crearTx();
    tx.loteAlmacen.findFirst.mockResolvedValue({ id: 1 });
    const r = await aplicar(prisma, armarPlan());
    expect(r).toMatchObject({ lotes: 0, lotesOmitidos: 1 });
    expect(tx.loteAlmacen.create).not.toHaveBeenCalled();
    expect(tx.movimientoAlmacen.create).not.toHaveBeenCalled();
  });
});
