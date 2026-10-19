const mockTx = {
  remisionCabecera: { updateMany: jest.fn(), findUnique: jest.fn() },
  inventario: { findFirst: jest.fn(), update: jest.fn(), create: jest.fn() },
  ingresoDetalle: { findFirst: jest.fn() },
};

jest.mock('../../config/prisma-client', () => ({
  remisionCabecera: { findUnique: jest.fn() },
  $transaction: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const service = require('./remisiones.service');

const remisionBase = (overrides = {}) => ({
  id: 1, estado: 'pendiente', farmaciaDestinoId: 9, fecha: new Date('2026-01-01'),
  detalles: [{ medicamentoId: 3, cantidad: 50, lote: 'L1' }],
  ...overrides,
});

describe('remisiones.service.actualizarEstado — condición de carrera de doble-conteo de stock', () => {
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

  it('rechaza con 409 sin tocar Inventario si la transición atómica pierde la carrera (confirmación duplicada concurrente)', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase());
    mockTx.remisionCabecera.updateMany.mockResolvedValue({ count: 0 }); // otra confirmación concurrente ya ganó
    await expect(service.actualizarEstado(1, 'confirmada')).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    expect(mockTx.inventario.findFirst).not.toHaveBeenCalled();
    expect(mockTx.inventario.update).not.toHaveBeenCalled();
    expect(mockTx.inventario.create).not.toHaveBeenCalled();
  });

  it('incrementa un lote de inventario existente al confirmar (sin duplicar) cuando gana la transición atómica', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase());
    mockTx.remisionCabecera.updateMany.mockResolvedValue({ count: 1 });
    mockTx.inventario.findFirst.mockResolvedValue({ id: 55, existencia: 100 });
    mockTx.remisionCabecera.findUnique.mockResolvedValue({ ...remisionBase(), estado: 'confirmada' });
    await service.actualizarEstado(1, 'confirmada');
    expect(mockTx.inventario.update).toHaveBeenCalledWith({ where: { id: 55 }, data: { existencia: { increment: 50 } } });
    expect(mockTx.inventario.create).not.toHaveBeenCalled();
  });

  it('crea un nuevo lote de inventario si no existe uno igual (medicamento+farmacia+lote)', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase());
    mockTx.remisionCabecera.updateMany.mockResolvedValue({ count: 1 });
    mockTx.inventario.findFirst.mockResolvedValue(null);
    mockTx.ingresoDetalle.findFirst.mockResolvedValue(null);
    mockTx.remisionCabecera.findUnique.mockResolvedValue({ ...remisionBase(), estado: 'confirmada' });
    await service.actualizarEstado(1, 'confirmada');
    expect(mockTx.inventario.create).toHaveBeenCalled();
    expect(mockTx.inventario.update).not.toHaveBeenCalled();
  });

  it('no toca Inventario si se anula en vez de confirmar', async () => {
    prisma.remisionCabecera.findUnique.mockResolvedValue(remisionBase());
    mockTx.remisionCabecera.updateMany.mockResolvedValue({ count: 1 });
    mockTx.remisionCabecera.findUnique.mockResolvedValue({ ...remisionBase(), estado: 'anulada' });
    await service.actualizarEstado(1, 'anulada');
    expect(mockTx.inventario.findFirst).not.toHaveBeenCalled();
  });
});
