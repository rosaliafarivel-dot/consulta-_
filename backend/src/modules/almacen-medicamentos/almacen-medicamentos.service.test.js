jest.mock('../../config/prisma-client', () => {
  const tx = {
    almMedProveedor: { upsert: jest.fn(), findUnique: jest.fn() },
    almMedProducto: { findFirst: jest.fn() },
    almMedIngreso: { aggregate: jest.fn(), create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
    almMedLote: { create: jest.fn(), update: jest.fn(), updateMany: jest.fn(), delete: jest.fn(), findUnique: jest.fn() },
    almMedSalida: { aggregate: jest.fn(), create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
    almMedDetalleSalida: { create: jest.fn(), deleteMany: jest.fn() },
    almMedUnidadDestino: { findFirst: jest.fn(), create: jest.fn() },
    almMedCierreMensual: { create: jest.fn(), findFirst: jest.fn() },
    almMedCierreMensualDetalle: { createMany: jest.fn() },
  };

  return {
    almMedIngreso: { aggregate: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
    almMedSalida: { aggregate: jest.fn(), findUnique: jest.fn(), findMany: jest.fn() },
    almMedCierreMensual: { findFirst: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    almMedLote: { findMany: jest.fn(), findUnique: jest.fn() },
    almMedProducto: { findMany: jest.fn() },
    almMedDetalleSalida: { findMany: jest.fn() },
    $transaction: jest.fn(async (fn) => fn(tx)),
    __tx: tx,
  };
});

const prisma = require('../../config/prisma-client');
const service = require('./almacen-medicamentos.service');
const { montoEnLetras } = require('./almacen-medicamentos.reportes');

beforeEach(() => {
  jest.clearAllMocks();
});

describe('almacen-medicamentos.service', () => {
  test('siguienteNumeroIngreso arranca en 513 para gestión 2026 sin notas previas', async () => {
    prisma.almMedIngreso.aggregate.mockResolvedValueOnce({ _max: { correlativoAnual: null } });
    const res = await service.siguienteNumeroIngreso('2026-10-05', 'compra_local');
    expect(res).toEqual({ numeroNota: 'N.º 513', correlativo: 513, gestion: 2026 });
  });

  test('siguienteNumeroIngreso añade sufijo -RMB cuando tipo es reembolso', async () => {
    prisma.almMedIngreso.aggregate.mockResolvedValueOnce({ _max: { correlativoAnual: 520 } });
    const res = await service.siguienteNumeroIngreso('2026-11-01', 'reembolso');
    expect(res).toEqual({ numeroNota: 'N.º 521-RMB', correlativo: 521, gestion: 2026 });
  });

  test('actualizarIngreso rechaza tipo apertura o reembolso con ApiError 409', async () => {
    prisma.__tx.almMedIngreso.findUnique.mockResolvedValueOnce({
      id: 7,
      tipoIngreso: 'reembolso',
      fechaIngreso: new Date('2026-10-15T00:00:00.000Z'),
      lotes: [],
    });

    await expect(service.actualizarIngreso(7, { items: [] }, { id: 1 }))
      .rejects.toMatchObject({ status: 409, code: 'tipo_no_editable' });
  });

  test('actualizarIngreso rechaza edición si el periodo mensual ya fue cerrado', async () => {
    prisma.__tx.almMedIngreso.findUnique.mockResolvedValueOnce({
      id: 8,
      tipoIngreso: 'compra_local',
      fechaIngreso: new Date('2026-09-15T00:00:00.000Z'),
      lotes: [],
    });
    prisma.__tx.almMedCierreMensual.findFirst.mockResolvedValueOnce({ id: 99 });

    await expect(service.actualizarIngreso(8, { items: [] }, { id: 1 }))
      .rejects.toMatchObject({ status: 409, code: 'periodo_cerrado' });
  });

  test('crearSalida rechaza cuando el lote no tiene stock suficiente (ApiError 409)', async () => {
    prisma.__tx.almMedCierreMensual.findFirst.mockResolvedValueOnce(null);
    prisma.__tx.almMedSalida.aggregate.mockResolvedValueOnce({ _max: { numeroSalida: 4 } });
    prisma.__tx.almMedSalida.create.mockResolvedValueOnce({ id: 50, numeroSalida: 5 });
    prisma.__tx.almMedLote.findUnique.mockResolvedValueOnce({
      id: 10,
      codigoLote: 'L-001',
      cantidadActual: 5,
      esReembolso: false,
    });

    await expect(
      service.crearSalida(
        {
          fechaSalida: '2026-11-10',
          unidadDestinoId: 1,
          solicitadoPor: 'Lic. Pérez',
          detalle: [{ loteId: 10, cantidad: 12 }],
        },
        { id: 1, establecimientoId: 1 },
      ),
    ).rejects.toMatchObject({ status: 409, code: 'stock_insuficiente' });
  });

  test('procesarReembolso consolida por producto y calcula CPP a 6 decimales', async () => {
    prisma.__tx.almMedCierreMensual.findFirst.mockResolvedValueOnce(null);
    prisma.__tx.almMedProveedor.upsert.mockResolvedValueOnce({ id: 3, nombre: 'VARIOS PACIENTES' });
    prisma.__tx.almMedIngreso.aggregate.mockResolvedValueOnce({ _max: { correlativoAnual: 530 } });
    prisma.__tx.almMedIngreso.create.mockResolvedValueOnce({
      id: 100,
      numeroNota: 'N.º 531-RMB',
      almacen: 'REGIONAL LA PAZ',
      recibidoPor: 'Lic. Flores',
      observacion: 'Reembolso Nov',
    });
    prisma.__tx.almMedProducto.findFirst
      .mockResolvedValueOnce({ id: 42, nombre: 'PARACETAMOL' })
      .mockResolvedValueOnce({ id: 42, nombre: 'PARACETAMOL' });
    prisma.__tx.almMedLote.create
      .mockResolvedValueOnce({ id: 201 })
      .mockResolvedValueOnce({ id: 202 });
    prisma.__tx.almMedUnidadDestino.findFirst.mockResolvedValueOnce({ id: 9, nombre: 'REEMBOLSO INTERNO' });
    prisma.__tx.almMedSalida.aggregate.mockResolvedValueOnce({ _max: { numeroSalida: 10 } });
    prisma.__tx.almMedSalida.create.mockResolvedValueOnce({ id: 300, numeroSalida: 11 });
    prisma.__tx.almMedDetalleSalida.create.mockResolvedValueOnce({ id: 400 });
    prisma.__tx.almMedIngreso.findUnique.mockResolvedValueOnce({ id: 100, numeroNota: 'N.º 531-RMB' });
    prisma.__tx.almMedSalida.findUnique.mockResolvedValueOnce({ id: 300, tipoSalida: 'EGRESO_REEMBOLSO' });

    const res = await service.procesarReembolso(
      {
        ingreso: { fechaIngreso: '2026-11-28', almacen: 'REGIONAL LA PAZ', recibidoPor: 'Lic. Flores' },
        proveedor: { nombre: 'VARIOS PACIENTES' },
        items: [
          { productoId: 42, cantidad: 10, precioUnitario: 2.0 }, // 20.00
          { productoId: 42, cantidad: 20, precioUnitario: 5.0 }, // 100.00 => total 120 / 30 = 4.000000
        ],
      },
      { id: 1, establecimientoId: 1 },
    );

    expect(res.ingreso.id).toBe(100);
    expect(prisma.__tx.almMedDetalleSalida.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          cantidad: 30,
          precioUnitarioReembolso: 4,
        }),
      }),
    );
  });

  test('montoEnLetras convierte correctamente montos en bolivianos', () => {
    expect(montoEnLetras(1250.5)).toBe('MIL DOSCIENTOS CINCUENTA 50/100 BOLIVIANOS');
    expect(montoEnLetras(0)).toBe('CERO 00/100 BOLIVIANOS');
  });

  test('si otra sesión cierra el periodo se vuelve a comprobar antes de descontar', async () => {
    prisma.$transaction.mockRejectedValueOnce({ code: 'P2034' });
    prisma.__tx.almMedCierreMensual.findFirst.mockResolvedValueOnce({ id: 5 });
    await expect(service.crearSalida({
      fechaSalida: '2026-11-10', unidadDestinoId: 1, detalle: [{ loteId: 10, cantidad: 1 }],
    })).rejects.toMatchObject({ code: 'periodo_cerrado' });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(prisma.__tx.almMedLote.update).not.toHaveBeenCalled();
  });

  test('una edición no puede incrementar el stock mediante una cantidad negativa', async () => {
    prisma.__tx.almMedSalida.findUnique.mockResolvedValueOnce({
      id: 50, fechaSalida: new Date('2026-11-10'), tipoSalida: 'normal', detalles: [],
    });
    await expect(service.actualizarSalida(50, { detalle: [{ loteId: 10, cantidad: -2 }] }))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.__tx.almMedLote.update).not.toHaveBeenCalled();
  });

  test('el cierre histórico informa las filas faltantes sin recalcular el saldo', async () => {
    prisma.almMedCierreMensual.findUnique.mockResolvedValueOnce({
      totalItems: 321, detalles: Array(319).fill({ saldoMesImporte: '0.1' }), importeSaldoMes: '123.45',
    });
    const cierre = await service.obtenerCierreMensual(2);
    expect(cierre.advertencia).toMatch(/321.*319/);
    expect(cierre.advertencia).toContain('Bs 91,55 mayor');
    expect(cierre.importeSaldoMes).toBe('123.45');
  });
});
