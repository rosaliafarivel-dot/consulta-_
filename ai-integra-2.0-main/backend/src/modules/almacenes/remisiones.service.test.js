const mockTx = {
  remisionCabecera: { updateMany: jest.fn(), findUnique: jest.fn() },
  inventario: { findFirst: jest.fn(), update: jest.fn(), create: jest.fn() },
};

jest.mock('../../config/prisma-client', () => ({
  remisionCabecera: { findUnique: jest.fn() },
  $transaction: jest.fn(),
}));
jest.mock('./stock.service', () => ({
  nombreUsuario: jest.fn().mockResolvedValue('Ana Farmacéutica'),
  descontarFIFO: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const stock = require('./stock.service');
const service = require('./remisiones.service');

const remisionBase = (overrides = {}) => ({
  id: 1, codigo: 'REM-2026-001', almacenId: 1, estado: 'pendiente', farmaciaDestinoId: 9, destino: 'Farmacia Central',
  fecha: new Date('2026-01-01'),
  detalles: [{ medicamentoId: 3, cantidad: 50, lote: 'L1' }],
  ...overrides,
});
const loteOrigen = (overrides = {}) => ({
  id: 10, lote: 'L1', fechaVencimiento: new Date('2028-03-31'), proveedor: { nombre: 'Droguería Sur' }, ...overrides,
});

describe('remisiones.service.actualizarEstado', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((arg) => (typeof arg === 'function' ? arg(mockTx) : Promise.all(arg)));
  });

  it('rechaza un estado fuera de la whitelist', async () => {
    await expect(service.actualizarEstado(1, 'aprobada')).rejects.toMatchObject({ status: 400, code: 'estado_invalido' });
  });

  it('rechaza con 404 si la remisión no existe', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(null);
    await expect(service.actualizarEstado(1, 'confirmada')).rejects.toMatchObject({ status: 404 });
  });

  it('rechaza con 409 si la remisión ya no está pendiente (chequeo previo)', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase({ estado: 'confirmada' }));
    await expect(service.actualizarEstado(1, 'confirmada')).rejects.toMatchObject({ status: 409 });
  });

  it('rechaza con 409 sin tocar stock si la transición atómica pierde la carrera (confirmación duplicada)', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase());
    mockTx.remisionCabecera.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.actualizarEstado(1, 'confirmada')).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    expect(stock.descontarFIFO).not.toHaveBeenCalled();
    expect(mockTx.inventario.update).not.toHaveBeenCalled();
    expect(mockTx.inventario.create).not.toHaveBeenCalled();
  });

  it('descuenta del almacén origen (lote indicado) y suma a un lote de farmacia existente sin duplicar', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase());
    mockTx.remisionCabecera.updateMany.mockResolvedValue({ count: 1 });
    mockTx.remisionCabecera.findUnique.mockResolvedValue({ ...remisionBase(), estado: 'confirmada' });
    stock.descontarFIFO.mockResolvedValue([{ lote: loteOrigen(), tomado: 50, saldo: 0 }]);
    mockTx.inventario.findFirst.mockResolvedValue({ id: 55, existencia: 100 });

    await service.actualizarEstado(1, 'confirmada', 7);

    expect(stock.descontarFIFO).toHaveBeenCalledWith(mockTx, expect.objectContaining({
      almacenId: 1, medicamentoId: 3, cantidad: 50, lote: 'L1', tipo: 'remision', documento: 'REM-2026-001', usuario: 'Ana Farmacéutica',
    }));
    expect(mockTx.inventario.update).toHaveBeenCalledWith({ where: { id: 55 }, data: { existencia: { increment: 50 } } });
    expect(mockTx.inventario.create).not.toHaveBeenCalled();
  });

  it('sin lote en la línea usa FIFO y crea un inventario por cada lote consumido, con su vencimiento real', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase({ detalles: [{ medicamentoId: 3, cantidad: 50, lote: '' }] }));
    mockTx.remisionCabecera.updateMany.mockResolvedValue({ count: 1 });
    mockTx.remisionCabecera.findUnique.mockResolvedValue({ ...remisionBase(), estado: 'confirmada' });
    stock.descontarFIFO.mockResolvedValue([
      { lote: loteOrigen({ lote: 'A', fechaVencimiento: new Date('2027-01-31') }), tomado: 20, saldo: 0 },
      { lote: loteOrigen({ lote: 'B', fechaVencimiento: new Date('2027-09-30'), proveedor: null }), tomado: 30, saldo: 5 },
    ]);
    mockTx.inventario.findFirst.mockResolvedValue(null);

    await service.actualizarEstado(1, 'confirmada');

    expect(stock.descontarFIFO).toHaveBeenCalledWith(mockTx, expect.objectContaining({ lote: null }));
    expect(mockTx.inventario.create).toHaveBeenCalledTimes(2);
    expect(mockTx.inventario.create.mock.calls[0][0].data).toMatchObject({
      lote: 'A', existencia: 20, farmaciaId: 9, fechaVencimiento: new Date('2027-01-31'), proveedor: 'Droguería Sur',
    });
    expect(mockTx.inventario.create.mock.calls[1][0].data).toMatchObject({
      lote: 'B', existencia: 30, proveedor: 'Remisión interna de almacén',
    });
  });

  it('sin farmacia de destino solo descuenta el almacén y no toca Inventario', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase({ farmaciaDestinoId: null }));
    mockTx.remisionCabecera.updateMany.mockResolvedValue({ count: 1 });
    mockTx.remisionCabecera.findUnique.mockResolvedValue({ ...remisionBase(), estado: 'confirmada' });
    stock.descontarFIFO.mockResolvedValue([{ lote: loteOrigen(), tomado: 50, saldo: 0 }]);

    await service.actualizarEstado(1, 'confirmada');

    expect(stock.descontarFIFO).toHaveBeenCalledTimes(1);
    expect(mockTx.inventario.findFirst).not.toHaveBeenCalled();
  });

  it('si falta stock (409) propaga el error y no repone la farmacia', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase());
    mockTx.remisionCabecera.updateMany.mockResolvedValue({ count: 1 });
    stock.descontarFIFO.mockRejectedValue(Object.assign(new Error('Stock insuficiente'), { status: 409, code: 'stock_insuficiente' }));

    await expect(service.actualizarEstado(1, 'confirmada')).rejects.toMatchObject({ status: 409, code: 'stock_insuficiente' });
    expect(mockTx.inventario.update).not.toHaveBeenCalled();
    expect(mockTx.inventario.create).not.toHaveBeenCalled();
  });

  it('no toca stock ni Inventario si se anula en vez de confirmar', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase());
    mockTx.remisionCabecera.updateMany.mockResolvedValue({ count: 1 });
    mockTx.remisionCabecera.findUnique.mockResolvedValue({ ...remisionBase(), estado: 'anulada' });
    await service.actualizarEstado(1, 'anulada');
    expect(stock.descontarFIFO).not.toHaveBeenCalled();
    expect(mockTx.inventario.findFirst).not.toHaveBeenCalled();
  });
});
