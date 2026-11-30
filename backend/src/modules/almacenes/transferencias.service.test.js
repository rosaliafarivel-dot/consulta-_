const mockTx = {
  almacen: { findMany: jest.fn() },
  loteAlmacen: { findMany: jest.fn(), findUnique: jest.fn() },
  transferenciaCabecera: { create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), findUnique: jest.fn() },
  transferenciaDetalle: { create: jest.fn(), update: jest.fn(), findMany: jest.fn() },
};

jest.mock('../../config/prisma-client', () => ({
  $transaction: jest.fn(),
  transferenciaCabecera: { findUnique: jest.fn(), findMany: jest.fn() },
  loteAlmacen: { findMany: jest.fn() },
}));
jest.mock('./stock.service', () => ({
  nombreUsuario: jest.fn().mockResolvedValue('Ana Farmacéutica'),
  hoy: jest.fn(() => new Date('2026-09-30T00:00:00.000Z')),
  descontarFIFO: jest.fn(),
  ingresarLote: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const stock = require('./stock.service');
const service = require('./transferencias.service');

const almacenes = [
  { id: 1, nombre: 'Almacén Central', activo: true },
  { id: 2, nombre: 'Almacén UTI', activo: true },
];
const cabecera = (estado, detalles, extra = {}) => ({
  id: 12, codigo: 'TRF-2026-00012', fecha: new Date('2026-09-30'), almacenOrigenId: 1, almacenDestinoId: 2,
  usuario: 'u', observaciones: '', estado, origen: almacenes[0], destino: almacenes[1], detalles,
  despachadaEn: null, despachadaPor: '', recibidaEn: null, recibidaPor: '', anuladaEn: null, anuladaPor: '', motivoAnulacion: '', ...extra,
});
const lote = (id, codigo, iso) => ({ id, lote: codigo, fechaVencimiento: new Date(iso), fechaFabricacion: null, costoUnitario: 3.5, proveedorId: 4 });

beforeEach(() => {
  jest.clearAllMocks();
  prisma.$transaction.mockImplementation((fn) => fn(mockTx));
  mockTx.almacen.findMany.mockResolvedValue(almacenes);
  mockTx.loteAlmacen.findMany.mockResolvedValue([{ existencia: 100 }]);
  mockTx.transferenciaCabecera.create.mockResolvedValue({ id: 12 });
  mockTx.transferenciaCabecera.update.mockResolvedValue({});
  mockTx.transferenciaCabecera.updateMany.mockResolvedValue({ count: 1 });
  mockTx.transferenciaDetalle.findMany.mockResolvedValue([]);
  prisma.transferenciaCabecera.findUnique.mockResolvedValue(cabecera('pendiente', []));
  prisma.loteAlmacen.findMany.mockResolvedValue([]);
});

describe('transferencias.crear', () => {
  const base = { almacenOrigenId: 1, almacenDestinoId: 2, items: [{ medicamentoId: 3, cantidad: 30 }], usuarioId: 5 };

  it('valida origen≠destino, líneas y cantidades (400) sin abrir transacción', async () => {
    await expect(service.crear({ ...base, almacenDestinoId: 1 })).rejects.toMatchObject({ status: 400 });
    await expect(service.crear({ ...base, items: [] })).rejects.toMatchObject({ status: 400 });
    await expect(service.crear({ ...base, items: [{ medicamentoId: 3, cantidad: 0 }] })).rejects.toMatchObject({ status: 400 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('404 si un almacén no existe y 409 si está inactivo', async () => {
    mockTx.almacen.findMany.mockResolvedValue([almacenes[0]]);
    await expect(service.crear(base)).rejects.toMatchObject({ status: 404 });
    mockTx.almacen.findMany.mockResolvedValue([almacenes[0], { ...almacenes[1], activo: false }]);
    await expect(service.crear(base)).rejects.toMatchObject({ status: 409, code: 'almacen_inactivo' });
  });

  it('rechaza (409) una solicitud sin stock utilizable y no crea el documento', async () => {
    mockTx.loteAlmacen.findMany.mockResolvedValue([{ existencia: 10 }]);
    await expect(service.crear(base)).rejects.toMatchObject({ status: 409, code: 'stock_insuficiente' });
    expect(mockTx.transferenciaCabecera.create).not.toHaveBeenCalled();
  });

  it('por defecto queda PENDIENTE: crea una línea por medicamento y no mueve stock', async () => {
    await service.crear({ ...base, items: [{ medicamentoId: 3, cantidad: 5 }, { medicamentoId: 3, cantidad: 10 }] });
    expect(mockTx.transferenciaCabecera.create.mock.calls[0][0].data).toMatchObject({ estado: 'pendiente' });
    expect(mockTx.transferenciaCabecera.update).toHaveBeenCalledWith({ where: { id: 12 }, data: { codigo: `TRF-${new Date().getFullYear()}-00012` } });
    expect(mockTx.transferenciaDetalle.create).toHaveBeenCalledTimes(1);
    expect(mockTx.transferenciaDetalle.create.mock.calls[0][0].data).toMatchObject({ medicamentoId: 3, cantidad: 15 });
    expect(stock.descontarFIFO).not.toHaveBeenCalled();
    expect(stock.ingresarLote).not.toHaveBeenCalled();
  });

  it('directa: despacha y recibe en el mismo acto', async () => {
    const pendiente = cabecera('pendiente', [{ id: 1, medicamentoId: 3, cantidad: 30, loteOrigenId: null }]);
    const enTransito = cabecera('en_transito', [{ id: 1, medicamentoId: 3, cantidad: 30, loteOrigenId: 100 }]);
    mockTx.transferenciaCabecera.findUnique.mockResolvedValueOnce(pendiente).mockResolvedValueOnce(enTransito);
    stock.descontarFIFO.mockResolvedValue([{ lote: lote(100, 'A', '2027-01-31'), tomado: 30, saldo: 0 }]);
    mockTx.transferenciaDetalle.findMany.mockResolvedValue([{ id: 1, medicamentoId: 3, cantidad: 30, loteOrigenId: 100 }]);
    mockTx.loteAlmacen.findUnique.mockResolvedValue(lote(100, 'A', '2027-01-31'));
    stock.ingresarLote.mockResolvedValue({ id: 200 });

    await service.crear({ ...base, directa: true });

    expect(stock.descontarFIFO).toHaveBeenCalledWith(mockTx, expect.objectContaining({ almacenId: 1, tipo: 'transferencia_salida', cantidad: 30 }));
    expect(stock.ingresarLote).toHaveBeenCalledWith(mockTx, expect.objectContaining({ almacenId: 2, lote: 'A', cantidad: 30, tipo: 'transferencia_entrada' }));
  });
});

describe('transferencias.despachar', () => {
  it('reparte cada línea por los lotes consumidos (FIFO): reutiliza la línea y crea una por lote adicional', async () => {
    mockTx.transferenciaCabecera.findUnique.mockResolvedValue(cabecera('pendiente', [{ id: 1, medicamentoId: 3, cantidad: 30, loteOrigenId: null }]));
    stock.descontarFIFO.mockResolvedValue([
      { lote: lote(100, 'A', '2027-01-31'), tomado: 20, saldo: 0 },
      { lote: lote(101, 'B', '2027-09-30'), tomado: 10, saldo: 40 },
    ]);
    await service.despachar(12, 5);
    expect(mockTx.transferenciaCabecera.updateMany).toHaveBeenCalledWith({
      where: { id: 12, estado: 'pendiente' }, data: expect.objectContaining({ estado: 'en_transito', despachadaPor: 'Ana Farmacéutica' }),
    });
    expect(mockTx.transferenciaDetalle.update.mock.calls[0][0]).toMatchObject({ where: { id: 1 }, data: { loteOrigenId: 100, cantidad: 20 } });
    expect(mockTx.transferenciaDetalle.create.mock.calls[0][0].data).toMatchObject({ cabeceraId: 12, medicamentoId: 3, loteOrigenId: 101, cantidad: 10 });
  });

  it('409 sin tocar stock si pierde la carrera (ya despachada)', async () => {
    mockTx.transferenciaCabecera.findUnique.mockResolvedValue(cabecera('pendiente', []));
    mockTx.transferenciaCabecera.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.despachar(12, 5)).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    expect(stock.descontarFIFO).not.toHaveBeenCalled();
  });

  it('si falta stock al despachar propaga el 409 (la transacción se revierte)', async () => {
    mockTx.transferenciaCabecera.findUnique.mockResolvedValue(cabecera('pendiente', [{ id: 1, medicamentoId: 3, cantidad: 999, loteOrigenId: null }]));
    stock.descontarFIFO.mockRejectedValue(Object.assign(new Error('Stock insuficiente'), { status: 409, code: 'stock_insuficiente' }));
    await expect(service.despachar(12, 5)).rejects.toMatchObject({ status: 409, code: 'stock_insuficiente' });
  });

  it('404 si la transferencia no existe', async () => {
    mockTx.transferenciaCabecera.findUnique.mockResolvedValue(null);
    await expect(service.despachar(99, 5)).rejects.toMatchObject({ status: 404 });
  });
});

describe('transferencias.recibir', () => {
  const lineas = [
    { id: 1, medicamentoId: 3, cantidad: 20, loteOrigenId: 100 },
    { id: 2, medicamentoId: 3, cantidad: 10, loteOrigenId: 101 },
  ];
  beforeEach(() => {
    mockTx.transferenciaCabecera.findUnique.mockResolvedValue(cabecera('en_transito', lineas));
    mockTx.transferenciaDetalle.findMany.mockResolvedValue(lineas);
    mockTx.loteAlmacen.findUnique.mockImplementation(({ where }) => Promise.resolve(where.id === 100 ? lote(100, 'A', '2027-01-31') : lote(101, 'B', '2027-09-30')));
    stock.ingresarLote.mockResolvedValueOnce({ id: 200 }).mockResolvedValueOnce({ id: 201 });
  });

  it('recibe todo por defecto: un lote en destino por línea, conservando lote, vencimiento y costo', async () => {
    await service.recibir(12, undefined, 5);
    expect(stock.ingresarLote).toHaveBeenCalledTimes(2);
    expect(stock.ingresarLote.mock.calls[0][1]).toMatchObject({
      almacenId: 2, lote: 'A', cantidad: 20, costoUnitario: 3.5, proveedorId: 4, fechaVencimiento: new Date('2027-01-31'), tipo: 'transferencia_entrada',
    });
    expect(mockTx.transferenciaDetalle.update.mock.calls[1][0]).toMatchObject({ where: { id: 2 }, data: { cantidadRecibida: 10, loteDestinoId: 201 } });
  });

  it('recepción parcial: registra el faltante y solo ingresa lo recibido', async () => {
    await service.recibir(12, [{ trt_id: 1, cantidad: 15 }, { trt_id: 2, cantidad: 0 }], 5);
    expect(stock.ingresarLote).toHaveBeenCalledTimes(1);
    expect(stock.ingresarLote.mock.calls[0][1]).toMatchObject({ cantidad: 15, observaciones: expect.stringContaining('faltan 5') });
    expect(mockTx.transferenciaDetalle.update.mock.calls[1][0].data).toEqual({ cantidadRecibida: 0, loteDestinoId: null });
  });

  it('rechaza (400) recibir más de lo despachado o una cantidad negativa', async () => {
    await expect(service.recibir(12, [{ trt_id: 1, cantidad: 21 }], 5)).rejects.toMatchObject({ status: 400 });
    await expect(service.recibir(12, [{ trt_id: 1, cantidad: -1 }], 5)).rejects.toMatchObject({ status: 400 });
  });

  it('409 si no está en tránsito (p. ej. ya recibida)', async () => {
    mockTx.transferenciaCabecera.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.recibir(12, undefined, 5)).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    expect(stock.ingresarLote).not.toHaveBeenCalled();
  });
});

describe('transferencias.anular', () => {
  it('exige motivo', async () => {
    await expect(service.anular(12, '  ', 5)).rejects.toMatchObject({ status: 400 });
  });

  it('una pendiente se anula sin tocar stock', async () => {
    mockTx.transferenciaCabecera.findUnique.mockResolvedValue(cabecera('pendiente', [{ id: 1, medicamentoId: 3, cantidad: 20, loteOrigenId: null }]));
    await service.anular(12, 'error de carga', 5);
    expect(mockTx.transferenciaCabecera.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: 12, estado: 'pendiente' }, data: { estado: 'anulada', motivoAnulacion: 'error de carga' } });
    expect(stock.ingresarLote).not.toHaveBeenCalled();
  });

  it('en tránsito devuelve el stock al lote de origen', async () => {
    mockTx.transferenciaCabecera.findUnique.mockResolvedValue(cabecera('en_transito', [
      { id: 1, medicamentoId: 3, cantidad: 20, loteOrigenId: 100 }, { id: 2, medicamentoId: 3, cantidad: 10, loteOrigenId: 101 },
    ]));
    mockTx.loteAlmacen.findUnique.mockImplementation(({ where }) => Promise.resolve(where.id === 100 ? lote(100, 'A', '2027-01-31') : lote(101, 'B', '2027-09-30')));
    stock.ingresarLote.mockResolvedValue({ id: 1 });
    await service.anular(12, 'no se necesita', 5);
    expect(stock.ingresarLote).toHaveBeenCalledTimes(2);
    expect(stock.ingresarLote.mock.calls[0][1]).toMatchObject({ almacenId: 1, lote: 'A', cantidad: 20, tipo: 'transferencia_anulacion' });
  });

  it('409 si ya está completada o anulada', async () => {
    mockTx.transferenciaCabecera.findUnique.mockResolvedValue(cabecera('completada', []));
    await expect(service.anular(12, 'x', 5)).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    expect(stock.ingresarLote).not.toHaveBeenCalled();
  });
});

describe('transferencias.listar', () => {
  it('valida el estado del filtro', async () => {
    await expect(service.listar({ estado: 'volando' })).rejects.toMatchObject({ status: 400 });
  });
  it('cuenta faltantes solo en las completadas', async () => {
    prisma.transferenciaCabecera.findMany.mockResolvedValue([
      cabecera('completada', [{ medicamentoId: 3, cantidad: 20, cantidadRecibida: 15 }]),
      cabecera('en_transito', [{ medicamentoId: 3, cantidad: 20, cantidadRecibida: 0 }]),
    ]);
    const r = await service.listar();
    expect(r.map((x) => x.faltantes)).toEqual([5, 0]);
  });
});
