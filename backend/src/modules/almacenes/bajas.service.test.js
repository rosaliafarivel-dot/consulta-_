const mockTx = {
  almacen: { findUnique: jest.fn() },
  loteAlmacen: { findMany: jest.fn(), findUnique: jest.fn() },
  bajaCabecera: { create: jest.fn(), update: jest.fn() },
  bajaDetalle: { create: jest.fn() },
};

jest.mock('../../config/prisma-client', () => ({
  $transaction: jest.fn(),
  bajaCabecera: { findUnique: jest.fn(), findMany: jest.fn() },
}));
jest.mock('./stock.service', () => ({
  nombreUsuario: jest.fn().mockResolvedValue('Ana Farmacéutica'),
  hoy: jest.fn(() => new Date('2026-09-30T00:00:00.000Z')),
  descontarFIFO: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const stock = require('./stock.service');
const service = require('./bajas.service');

const lote = (id, codigo, existencia, extra = {}) => ({ id, lote: codigo, almacenId: 1, medicamentoId: 3, existencia, costoUnitario: 2, ...extra });

beforeEach(() => {
  jest.clearAllMocks();
  prisma.$transaction.mockImplementation((fn) => fn(mockTx));
  mockTx.almacen.findUnique.mockResolvedValue({ id: 1, nombre: 'Central' });
  mockTx.bajaCabecera.create.mockResolvedValue({ id: 7 });
  mockTx.bajaCabecera.update.mockResolvedValue({});
  prisma.bajaCabecera.findUnique.mockResolvedValue({
    id: 7, codigo: 'BAJ-X', fecha: new Date(), almacenId: 1, almacen: { nombre: 'Central' }, motivo: 'vencido', observaciones: '', usuario: 'u', detalles: [],
  });
});

describe('bajas.crear', () => {
  const base = { almacenId: 1, motivo: 'deterioro', items: [{ loteId: 10, cantidad: 4 }], usuarioId: 5 };

  it('valida almacén, motivo y que «otro» lleve observaciones', async () => {
    await expect(service.crear({ ...base, almacenId: null })).rejects.toMatchObject({ status: 400 });
    await expect(service.crear({ ...base, motivo: 'magia' })).rejects.toMatchObject({ status: 400, code: 'motivo_invalido' });
    await expect(service.crear({ ...base, motivo: 'otro' })).rejects.toMatchObject({ status: 400 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rechaza una baja sin líneas', async () => {
    await expect(service.crear({ ...base, items: [] })).rejects.toMatchObject({ status: 400 });
  });

  it('descuenta el lote indicado (admitiendo vencidos), deja el motivo en kardex y guarda el costo', async () => {
    mockTx.loteAlmacen.findUnique.mockResolvedValue(lote(10, 'L1', 10));
    await service.crear(base);
    expect(stock.descontarFIFO).toHaveBeenCalledWith(mockTx, expect.objectContaining({
      almacenId: 1, medicamentoId: 3, cantidad: 4, lote: 'L1', tipo: 'baja', incluirVencidos: true, observaciones: 'Deterioro o daño',
    }));
    expect(mockTx.bajaDetalle.create.mock.calls[0][0].data).toMatchObject({ cabeceraId: 7, loteId: 10, cantidad: 4, costoUnitario: 2 });
  });

  it('404 si el lote es de otro almacén y 409 si pide más de lo que hay', async () => {
    mockTx.loteAlmacen.findUnique.mockResolvedValue(lote(10, 'L1', 10, { almacenId: 2 }));
    await expect(service.crear(base)).rejects.toMatchObject({ status: 404, code: 'lote_no_encontrado' });
    mockTx.loteAlmacen.findUnique.mockResolvedValue(lote(10, 'L1', 3));
    await expect(service.crear(base)).rejects.toMatchObject({ status: 409, code: 'stock_insuficiente' });
    expect(stock.descontarFIFO).not.toHaveBeenCalled();
  });

  it('incluirVencidos arma la baja con todos los lotes vencidos con saldo y motivo «vencido»', async () => {
    mockTx.loteAlmacen.findMany.mockResolvedValue([lote(10, 'L1', 6), lote(11, 'L2', 9)]);
    mockTx.loteAlmacen.findUnique.mockImplementation(({ where }) => Promise.resolve(where.id === 10 ? lote(10, 'L1', 6) : lote(11, 'L2', 9)));
    await service.crear({ almacenId: 1, incluirVencidos: true, usuarioId: 5 });
    expect(mockTx.loteAlmacen.findMany.mock.calls[0][0].where).toMatchObject({ almacenId: 1, existencia: { gt: 0 }, fechaVencimiento: { lt: new Date('2026-09-30T00:00:00.000Z') } });
    expect(stock.descontarFIFO).toHaveBeenCalledTimes(2);
    expect(stock.descontarFIFO.mock.calls.map((c) => c[1].cantidad)).toEqual([6, 9]);
    expect(mockTx.bajaCabecera.create.mock.calls[0][0].data.motivo).toBe('vencido');
  });

  it('incluirVencidos sin lotes vencidos avisa en vez de crear una baja vacía', async () => {
    mockTx.loteAlmacen.findMany.mockResolvedValue([]);
    await expect(service.crear({ almacenId: 1, incluirVencidos: true })).rejects.toMatchObject({ status: 400 });
    expect(mockTx.bajaCabecera.create).not.toHaveBeenCalled();
  });
});
