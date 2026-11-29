const mockTx = {
  ingresoCabecera: { updateMany: jest.fn(), findUnique: jest.fn() },
  ingresoDetalle: { findMany: jest.fn() },
};

jest.mock('../../config/prisma-client', () => ({
  ingresoCabecera: { findUnique: jest.fn() },
  $transaction: jest.fn(),
}));
jest.mock('./stock.service', () => ({
  nombreUsuario: jest.fn().mockResolvedValue('Ana Farmacéutica'),
  ingresarLote: jest.fn(),
}));
jest.mock('./proveedores.service', () => ({
  obtenerOCrearPorNombre: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const stock = require('./stock.service');
const proveedores = require('./proveedores.service');
const service = require('./ingresos.service');

const ingreso = (overrides = {}) => ({
  id: 1, codigo: 'ING-2026-001', almacenId: 1, tipo: 'compra', proveedor: 'Droguería Sur',
  estado: 'pendiente', fecha: new Date('2026-01-01'), observaciones: '', ...overrides,
});
const detalle = (overrides = {}) => ({
  id: 10, cabeceraId: 1, medicamentoId: 3, cantidad: 100, lote: 'L1',
  fechaVencimiento: new Date('2028-03-31'), costoUnitario: '2.50', ubicacionRack: 'rack 6', ...overrides,
});

describe('ingresos.service.actualizarEstado', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((fn) => fn(mockTx));
    mockTx.ingresoCabecera.updateMany.mockResolvedValue({ count: 1 });
    mockTx.ingresoCabecera.findUnique.mockResolvedValue(ingreso({ estado: 'confirmado' }));
    proveedores.obtenerOCrearPorNombre.mockResolvedValue({ id: 4 });
  });

  it('rechaza un estado inválido (400) y un ingreso inexistente (404)', async () => {
    await expect(service.actualizarEstado(1, 'listo')).rejects.toMatchObject({ status: 400 });
    prisma.ingresoCabecera.findUnique.mockResolvedValue(null);
    await expect(service.actualizarEstado(1, 'confirmado')).rejects.toMatchObject({ status: 404 });
  });

  it('un ingreso que ya no está pendiente no puede cambiar de estado (409): el stock ya se movió', async () => {
    prisma.ingresoCabecera.findUnique.mockResolvedValue(ingreso({ estado: 'confirmado' }));
    await expect(service.actualizarEstado(1, 'anulado')).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    expect(stock.ingresarLote).not.toHaveBeenCalled();
  });

  it('al confirmar crea un lote por línea con costo, rack, proveedor y documento', async () => {
    prisma.ingresoCabecera.findUnique.mockResolvedValue(ingreso());
    mockTx.ingresoDetalle.findMany.mockResolvedValue([detalle(), detalle({ id: 11, lote: '', medicamentoId: 5, cantidad: 20 })]);

    await service.actualizarEstado(1, 'confirmado', 7);

    expect(stock.ingresarLote).toHaveBeenCalledTimes(2);
    expect(stock.ingresarLote.mock.calls[0][1]).toMatchObject({
      almacenId: 1, medicamentoId: 3, lote: 'L1', cantidad: 100, costoUnitario: '2.50', ubicacionRack: 'rack 6',
      proveedorId: 4, ingresoDetalleId: 10, tipo: 'ingreso', documento: 'ING-2026-001', usuario: 'Ana Farmacéutica',
    });
    expect(stock.ingresarLote.mock.calls[1][1].lote).toBe('SL-11'); // línea sin lote → código provisional
  });

  it('pierde la carrera (count 0) → 409 sin sumar stock', async () => {
    prisma.ingresoCabecera.findUnique.mockResolvedValue(ingreso());
    mockTx.ingresoCabecera.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.actualizarEstado(1, 'confirmado')).rejects.toMatchObject({ status: 409 });
    expect(stock.ingresarLote).not.toHaveBeenCalled();
  });

  it('no confirma un ingreso sin líneas (409 ingreso_vacio)', async () => {
    prisma.ingresoCabecera.findUnique.mockResolvedValue(ingreso());
    mockTx.ingresoDetalle.findMany.mockResolvedValue([]);
    await expect(service.actualizarEstado(1, 'confirmado')).rejects.toMatchObject({ status: 409, code: 'ingreso_vacio' });
  });

  it('anular un ingreso pendiente no toca el stock', async () => {
    prisma.ingresoCabecera.findUnique.mockResolvedValue(ingreso());
    mockTx.ingresoCabecera.findUnique.mockResolvedValue(ingreso({ estado: 'anulado' }));
    await service.actualizarEstado(1, 'anulado');
    expect(stock.ingresarLote).not.toHaveBeenCalled();
    expect(mockTx.ingresoDetalle.findMany).not.toHaveBeenCalled();
  });

  it('un ingreso sin proveedor confirma con proveedorId null', async () => {
    prisma.ingresoCabecera.findUnique.mockResolvedValue(ingreso({ proveedor: '' }));
    mockTx.ingresoDetalle.findMany.mockResolvedValue([detalle()]);
    proveedores.obtenerOCrearPorNombre.mockResolvedValue(null);
    await service.actualizarEstado(1, 'confirmado');
    expect(stock.ingresarLote.mock.calls[0][1].proveedorId).toBeNull();
  });
});
