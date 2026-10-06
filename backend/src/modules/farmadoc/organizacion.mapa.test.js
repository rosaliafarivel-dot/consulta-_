jest.mock('../../config/prisma-client', () => ({
  farmadocDepartamento: { findMany: jest.fn() },
  farmadocSucursal: { findUnique: jest.fn() },
  farmadocMovimiento: { findMany: jest.fn(), findFirst: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./organizacion.service');

beforeEach(() => jest.clearAllMocks());

describe('organizacion.mapaSucursales', () => {
  it('omite departamentos sin sucursales activas y trae el estado del mes de cada sucursal', async () => {
    prisma.farmadocDepartamento.findMany.mockResolvedValue([
      { id: 1, nombre: 'La Paz', sucursales: [{ id: 10, nombre: 'Centro', direccion: 'Av. 1' }, { id: 11, nombre: 'El Alto', direccion: null }] },
      { id: 2, nombre: 'Pando', sucursales: [] },
    ]);
    prisma.farmadocMovimiento.findMany.mockResolvedValue([{ sucursalId: 10, estado: 'enviado' }]);
    const r = await service.mapaSucursales(new Date(2026, 9, 5));
    expect(r.periodo).toEqual({ mes: 10, anio: 2026 });
    expect(r.departamentos).toHaveLength(1);
    expect(r.departamentos[0].sucursales.map((s) => [s.fds_id, s.fds_estado_periodo])).toEqual([[10, 'enviado'], [11, null]]);
  });
});

describe('organizacion.stockSucursal', () => {
  it('rechaza un id inválido y una sucursal inexistente', async () => {
    await expect(service.stockSucursal('abc')).rejects.toBeTruthy();
    prisma.farmadocSucursal.findUnique.mockResolvedValue(null);
    await expect(service.stockSucursal(99)).rejects.toMatchObject({ status: 404 });
  });

  it('sin reportes enviados devuelve la lista vacía y periodo null', async () => {
    prisma.farmadocSucursal.findUnique.mockResolvedValue({ id: 10, nombre: 'Centro' });
    prisma.farmadocMovimiento.findFirst.mockResolvedValue(null);
    const r = await service.stockSucursal(10);
    expect(r).toEqual({ fds_id: 10, fds_nombre: 'Centro', periodo: null, estado: null, insumos: [] });
  });

  it('usa sólo reportes enviados/validados, marca el bajo mínimo y ordena por categoría y nombre', async () => {
    prisma.farmadocSucursal.findUnique.mockResolvedValue({ id: 10, nombre: 'Centro' });
    const linea = (id, nombre, categoria, saldo, minimo) => ({
      ingresos: 0, egresos: 0, saldoActual: saldo,
      insumo: { id, nombre, unidadMedida: 'cajas', stockMinimo: minimo, categoria: { nombre: categoria } },
    });
    prisma.farmadocMovimiento.findFirst.mockResolvedValue({
      mes: 9, anio: 2026, estado: 'validado',
      lineas: [linea(2, 'Paracetamol', 'Medicamentos', 3, 5), linea(1, 'Amoxicilina', 'Medicamentos', 20, 6), linea(3, 'Gasa', 'Curación', 0, 0)],
    });
    const r = await service.stockSucursal(10);
    const where = prisma.farmadocMovimiento.findFirst.mock.calls[0][0].where;
    expect(where.estado).toEqual({ in: ['enviado', 'validado'] });
    expect(r.periodo).toEqual({ mes: 9, anio: 2026 });
    expect(r.insumos.map((i) => i.fdi_nombre)).toEqual(['Gasa', 'Amoxicilina', 'Paracetamol']);
    expect(r.insumos.map((i) => i.bajo_minimo)).toEqual([false, false, true]); // mínimo 0 nunca alerta
  });
});
