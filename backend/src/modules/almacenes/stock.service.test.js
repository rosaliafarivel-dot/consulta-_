jest.mock('../../config/prisma-client', () => ({
  usuario: { findUnique: jest.fn() },
  loteAlmacen: { findMany: jest.fn(), findUnique: jest.fn() },
  movimientoAlmacen: { findMany: jest.fn() },
  medicamento: { findUnique: jest.fn() },
  $transaction: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const service = require('./stock.service');

const d = (iso) => new Date(`${iso}T00:00:00.000Z`);
const makeTx = () => ({
  loteAlmacen: { findMany: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), findUnique: jest.fn() },
  movimientoAlmacen: { create: jest.fn().mockResolvedValue({}) },
});

describe('stock.service.descontarFIFO', () => {
  it('consume primero el lote que vence antes y deja un movimiento por lote con su saldo', async () => {
    const tx = makeTx();
    tx.loteAlmacen.findMany.mockResolvedValue([
      { id: 1, lote: 'A', existencia: 5, fechaVencimiento: d('2099-01-01') },
      { id: 2, lote: 'B', existencia: 10, fechaVencimiento: d('2099-06-01') },
    ]);
    tx.loteAlmacen.updateMany.mockResolvedValue({ count: 1 });

    const r = await service.descontarFIFO(tx, { almacenId: 1, medicamentoId: 3, cantidad: 8, tipo: 'remision', documento: 'REM-1' });

    expect(r.map((x) => [x.lote.lote, x.tomado, x.saldo])).toEqual([['A', 5, 0], ['B', 3, 7]]);
    expect(tx.loteAlmacen.findMany.mock.calls[0][0].orderBy).toEqual([{ fechaVencimiento: 'asc' }, { id: 'asc' }]);
    expect(tx.movimientoAlmacen.create).toHaveBeenCalledTimes(2);
    expect(tx.movimientoAlmacen.create.mock.calls[1][0].data).toMatchObject({ loteId: 2, tipo: 'remision', cantidad: 3, saldoLote: 7, documento: 'REM-1' });
  });

  it('excluye lotes vencidos por defecto (filtro fechaVencimiento >= hoy) y los admite con incluirVencidos', async () => {
    const tx = makeTx();
    tx.loteAlmacen.findMany.mockResolvedValue([{ id: 1, lote: 'A', existencia: 5, fechaVencimiento: d('2099-01-01') }]);
    tx.loteAlmacen.updateMany.mockResolvedValue({ count: 1 });
    await service.descontarFIFO(tx, { almacenId: 1, medicamentoId: 3, cantidad: 1 });
    expect(tx.loteAlmacen.findMany.mock.calls[0][0].where.fechaVencimiento).toEqual({ gte: service.hoy() });

    await service.descontarFIFO(tx, { almacenId: 1, medicamentoId: 3, cantidad: 1, incluirVencidos: true });
    expect(tx.loteAlmacen.findMany.mock.calls[1][0].where.fechaVencimiento).toBeUndefined();
  });

  it('lanza 409 stock_insuficiente sin descontar nada si no alcanza', async () => {
    const tx = makeTx();
    tx.loteAlmacen.findMany.mockResolvedValue([{ id: 1, lote: 'A', existencia: 5, fechaVencimiento: d('2099-01-01') }]);
    await expect(service.descontarFIFO(tx, { almacenId: 1, medicamentoId: 3, cantidad: 6 }))
      .rejects.toMatchObject({ status: 409, code: 'stock_insuficiente' });
    expect(tx.loteAlmacen.updateMany).not.toHaveBeenCalled();
    expect(tx.movimientoAlmacen.create).not.toHaveBeenCalled();
  });

  it('lanza 409 stock_concurrente si otro proceso vació el lote entre la lectura y el descuento', async () => {
    const tx = makeTx();
    tx.loteAlmacen.findMany.mockResolvedValue([{ id: 1, lote: 'A', existencia: 5, fechaVencimiento: d('2099-01-01') }]);
    tx.loteAlmacen.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.descontarFIFO(tx, { almacenId: 1, medicamentoId: 3, cantidad: 5 }))
      .rejects.toMatchObject({ status: 409, code: 'stock_concurrente' });
  });

  it('filtra por lote concreto cuando se indica', async () => {
    const tx = makeTx();
    tx.loteAlmacen.findMany.mockResolvedValue([{ id: 1, lote: 'A', existencia: 5, fechaVencimiento: d('2099-01-01') }]);
    tx.loteAlmacen.updateMany.mockResolvedValue({ count: 1 });
    await service.descontarFIFO(tx, { almacenId: 1, medicamentoId: 3, cantidad: 2, lote: 'A' });
    expect(tx.loteAlmacen.findMany.mock.calls[0][0].where).toMatchObject({ lote: 'A', almacenId: 1, medicamentoId: 3 });
  });

  it.each([0, -3, 1.5, 'x'])('rechaza cantidad inválida (%p) con 400', async (cantidad) => {
    await expect(service.descontarFIFO(makeTx(), { almacenId: 1, medicamentoId: 3, cantidad }))
      .rejects.toMatchObject({ status: 400 });
  });
});

describe('stock.service.ingresarLote', () => {
  it('crea el lote si no existe y registra el movimiento de ingreso', async () => {
    const tx = makeTx();
    tx.loteAlmacen.findFirst.mockResolvedValue(null);
    tx.loteAlmacen.create.mockResolvedValue({ id: 7, existencia: 40 });
    await service.ingresarLote(tx, { almacenId: 1, medicamentoId: 3, lote: 'L9', cantidad: 40, fechaVencimiento: d('2028-05-01'), costoUnitario: 2.5, documento: 'ING-1' });
    expect(tx.loteAlmacen.create.mock.calls[0][0].data).toMatchObject({ lote: 'L9', cantidadInicial: 40, existencia: 40, costoUnitario: 2.5 });
    expect(tx.movimientoAlmacen.create.mock.calls[0][0].data).toMatchObject({ loteId: 7, tipo: 'ingreso', cantidad: 40, saldoLote: 40, documento: 'ING-1' });
  });

  it('suma al lote existente cuando coincide el vencimiento', async () => {
    const tx = makeTx();
    tx.loteAlmacen.findFirst.mockResolvedValue({ id: 7, existencia: 10, fechaVencimiento: d('2028-05-01') });
    tx.loteAlmacen.update.mockResolvedValue({ id: 7, existencia: 25 });
    await service.ingresarLote(tx, { almacenId: 1, medicamentoId: 3, lote: 'L9', cantidad: 15, fechaVencimiento: d('2028-05-01') });
    expect(tx.loteAlmacen.update).toHaveBeenCalledWith({ where: { id: 7 }, data: { existencia: { increment: 15 }, cantidadInicial: { increment: 15 } } });
    expect(tx.loteAlmacen.create).not.toHaveBeenCalled();
    expect(tx.movimientoAlmacen.create.mock.calls[0][0].data.saldoLote).toBe(25);
  });

  it('rechaza con 409 lote_conflicto si el mismo lote llega con otro vencimiento', async () => {
    const tx = makeTx();
    tx.loteAlmacen.findFirst.mockResolvedValue({ id: 7, existencia: 10, fechaVencimiento: d('2028-05-01') });
    await expect(service.ingresarLote(tx, { almacenId: 1, medicamentoId: 3, lote: 'L9', cantidad: 5, fechaVencimiento: d('2029-01-01') }))
      .rejects.toMatchObject({ status: 409, code: 'lote_conflicto' });
    expect(tx.loteAlmacen.update).not.toHaveBeenCalled();
  });

  it('exige lote y fecha de vencimiento válida', async () => {
    const tx = makeTx();
    await expect(service.ingresarLote(tx, { almacenId: 1, medicamentoId: 3, lote: '', cantidad: 5, fechaVencimiento: d('2028-05-01') })).rejects.toMatchObject({ status: 400 });
    await expect(service.ingresarLote(tx, { almacenId: 1, medicamentoId: 3, lote: 'X', cantidad: 5, fechaVencimiento: 'no-es-fecha' })).rejects.toMatchObject({ status: 400 });
  });
});

describe('stock.service.kardex', () => {
  const mov = (id, tipo, cantidad, fecha) => ({
    id, tipo, cantidad, fecha: new Date(fecha), documento: `DOC-${id}`, usuario: 'u', observaciones: '',
    almacen: { nombre: 'Central' }, lote: { lote: 'L1', fechaVencimiento: d('2028-01-01') },
  });

  it('acumula el saldo cronológicamente y separa ingresos de salidas', async () => {
    prisma.medicamento.findUnique.mockResolvedValue({ id: 3, codigo: 'MED-003', nombreComercial: 'Amoxicilina' });
    prisma.movimientoAlmacen.findMany.mockResolvedValue([
      mov(1, 'ingreso', 100, '2026-01-01T10:00:00Z'),
      mov(2, 'remision', 30, '2026-01-02T10:00:00Z'),
      mov(3, 'transferencia_salida', 20, '2026-01-03T10:00:00Z'),
      mov(4, 'ajuste_entrada', 5, '2026-01-04T10:00:00Z'),
    ]);
    const r = await service.kardex({ medicamentoId: 3 });
    expect(r.movimientos.map((m) => m.saldo)).toEqual([100, 70, 50, 55]);
    expect(r).toMatchObject({ saldo_inicial: 0, saldo_final: 55, total_ingresos: 105, total_salidas: 50 });
  });

  it('con "desde" calcula el saldo inicial con lo anterior y solo lista lo posterior', async () => {
    prisma.medicamento.findUnique.mockResolvedValue({ id: 3, codigo: 'MED-003', nombreComercial: 'Amoxicilina' });
    prisma.movimientoAlmacen.findMany.mockResolvedValue([
      mov(1, 'ingreso', 100, '2026-01-01T10:00:00Z'),
      mov(2, 'remision', 30, '2026-02-01T10:00:00Z'),
    ]);
    const r = await service.kardex({ medicamentoId: 3, desde: '2026-01-15' });
    expect(r.saldo_inicial).toBe(100);
    expect(r.movimientos).toHaveLength(1);
    expect(r.movimientos[0]).toMatchObject({ salida: 30, saldo: 70 });
  });

  it('404 si el medicamento no existe y 400 si falta el id', async () => {
    prisma.medicamento.findUnique.mockResolvedValue(null);
    await expect(service.kardex({ medicamentoId: 99 })).rejects.toMatchObject({ status: 404 });
    await expect(service.kardex({})).rejects.toMatchObject({ status: 400 });
  });
});

describe('stock.service.reporteVencimientos y ajustes', () => {
  const lote = (id, iso, existencia, costo) => ({
    id, almacenId: 1, medicamentoId: 3, lote: `L${id}`, cantidadInicial: existencia, existencia, costoUnitario: costo,
    fechaFabricacion: null, fechaVencimiento: d(iso), ubicacionRack: '',
    almacen: { nombre: 'Central' }, medicamento: { nombreComercial: 'Amoxicilina', codigo: 'MED-003' }, proveedor: null,
  });

  it('separa vencidos de por vencer y suma el valor en riesgo', async () => {
    const hoy = service.hoy();
    const iso = (dias) => new Date(hoy.getTime() + dias * 86400000).toISOString().slice(0, 10);
    prisma.loteAlmacen.findMany.mockResolvedValue([lote(1, iso(-10), 10, 2), lote(2, iso(30), 5, 4)]);
    const r = await service.reporteVencimientos({ dias: 90 });
    expect(r.vencidos.map((x) => x.lta_id)).toEqual([1]);
    expect(r.por_vencer.map((x) => x.lta_id)).toEqual([2]);
    expect(r.valor_en_riesgo).toBe(40);
  });

  it('valida el rango de días', async () => {
    await expect(service.reporteVencimientos({ dias: -1 })).rejects.toMatchObject({ status: 400 });
    await expect(service.reporteVencimientos({ dias: 'abc' })).rejects.toMatchObject({ status: 400 });
  });

  it('el ajuste exige motivo y delta distinto de cero', async () => {
    await expect(service.ajustarLote({ loteId: 1, delta: 5, motivo: '  ' })).rejects.toMatchObject({ status: 400 });
    await expect(service.ajustarLote({ loteId: 1, delta: 0, motivo: 'x' })).rejects.toMatchObject({ status: 400 });
  });
});

describe('stock.service: mínimos y reposición', () => {
  const minimo = (almacenId, medicamentoId, min, max = null) => ({
    id: 1, almacenId, medicamentoId, minimo: min, maximo: max,
    almacen: { nombre: `Alm ${almacenId}` }, medicamento: { nombreComercial: 'Amoxicilina', codigo: 'MED-003' },
  });
  const loteStock = (almacenId, existencia, tipo = 'central') => ({
    almacenId, medicamentoId: 3, existencia, almacen: { nombre: `Alm ${almacenId}`, tipo, activo: true },
  });

  beforeEach(() => {
    prisma.stockMinimoAlmacen = { findMany: jest.fn(), upsert: jest.fn(), findUnique: jest.fn(), delete: jest.fn() };
    prisma.almacen = { findUnique: jest.fn().mockResolvedValue({ id: 2 }) };
    prisma.medicamento.findUnique.mockResolvedValue({ id: 3 });
  });

  it('lista solo lo que está bajo el mínimo y sugiere reponer hasta el máximo con origen central', async () => {
    prisma.stockMinimoAlmacen.findMany.mockResolvedValue([minimo(2, 3, 20, 100)]);
    prisma.loteAlmacen.findMany.mockResolvedValue([loteStock(2, 5, 'uti'), loteStock(1, 300)]);
    const r = await service.reposicion({ almacenId: 2 });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      existencia_utilizable: 5, faltante: 15, cantidad_sugerida: 95, sin_stock: false,
      origen_sugerido: { id: 1, disponible: 300 }, cantidad_transferible: 95,
    });
  });

  it('sin máximo sugiere el doble del mínimo; limita lo transferible a lo que hay en central', async () => {
    prisma.stockMinimoAlmacen.findMany.mockResolvedValue([minimo(2, 3, 20)]);
    prisma.loteAlmacen.findMany.mockResolvedValue([loteStock(1, 12)]);
    const [fila] = await service.reposicion();
    expect(fila).toMatchObject({ existencia_utilizable: 0, sin_stock: true, cantidad_sugerida: 40, cantidad_transferible: 12 });
  });

  it('no incluye lo que está en o sobre el mínimo, y sin origen central no sugiere cantidad transferible', async () => {
    prisma.stockMinimoAlmacen.findMany.mockResolvedValue([minimo(2, 3, 20), { ...minimo(4, 3, 10), id: 2 }]);
    prisma.loteAlmacen.findMany.mockResolvedValue([loteStock(2, 20, 'uti')]);
    const r = await service.reposicion();
    expect(r.map((x) => x.smn_almacen_id)).toEqual([4]);
    expect(r[0]).toMatchObject({ origen_sugerido: null, cantidad_transferible: 0 });
  });

  it('guardarMinimo valida mínimo/máximo y hace upsert', async () => {
    await expect(service.guardarMinimo({ almacenId: 2, medicamentoId: 3, minimo: -1 })).rejects.toMatchObject({ status: 400 });
    await expect(service.guardarMinimo({ almacenId: 2, medicamentoId: 3, minimo: 10, maximo: 5 })).rejects.toMatchObject({ status: 400 });
    prisma.stockMinimoAlmacen.upsert.mockResolvedValue(minimo(2, 3, 10, 50));
    const r = await service.guardarMinimo({ almacenId: 2, medicamentoId: 3, minimo: 10, maximo: 50 });
    expect(prisma.stockMinimoAlmacen.upsert.mock.calls[0][0]).toMatchObject({ where: { almacenId_medicamentoId: { almacenId: 2, medicamentoId: 3 } }, update: { minimo: 10, maximo: 50 } });
    expect(r).toMatchObject({ smn_minimo: 10, smn_maximo: 50 });
  });
});
