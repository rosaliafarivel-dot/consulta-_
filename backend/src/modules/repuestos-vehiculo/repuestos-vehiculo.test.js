jest.mock('../../config/prisma-client', () => ({
  repuesto: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./repuestos-vehiculo.service');

const base = { rpv_codigo: ' REP-0001 ', rpv_nombre: 'Filtro de aceite', rpv_stock_actual: '15', rpv_stock_minimo: '5', rpv_costo_unitario: '45,50', rpv_tipo_vehiculo: 'automovil' };
const repBD = (extra = {}) => ({ id: 1, codigo: 'REP-0001', nombre: 'Filtro', categoria: null, tipoVehiculo: null, ubicacion: null, stockActual: 15, stockMinimo: 5, costoUnitario: '45.00', estado: 'activo', ...extra });

beforeEach(() => jest.resetAllMocks());

describe('normalizarRepuesto', () => {
  test('convierte números, acepta coma decimal y recorta', () => {
    expect(service.normalizarRepuesto(base)).toMatchObject({ codigo: 'REP-0001', stockActual: 15, stockMinimo: 5, costoUnitario: 45.5, tipoVehiculo: 'automovil' });
  });
  test('rechaza stock negativo o decimal, costo inválido y tipo desconocido', () => {
    expect(() => service.normalizarRepuesto({ ...base, rpv_stock_actual: '-1' })).toThrow('stock actual');
    expect(() => service.normalizarRepuesto({ ...base, rpv_stock_minimo: '2.5' })).toThrow('stock mínimo');
    expect(() => service.normalizarRepuesto({ ...base, rpv_costo_unitario: '-3' })).toThrow('costo unitario');
    expect(() => service.normalizarRepuesto({ ...base, rpv_tipo_vehiculo: 'tanque' })).toThrow('tipo de vehículo');
  });
  test('tipo de vehículo vacío se guarda como null', () => {
    expect(service.normalizarRepuesto({ ...base, rpv_tipo_vehiculo: '' }).tipoVehiculo).toBeNull();
  });
});

describe('stock crítico', () => {
  test('crítico = activo con stock actual <= mínimo', () => {
    expect(service.esCritico(repBD({ stockActual: 5, stockMinimo: 5 }))).toBe(true);
    expect(service.esCritico(repBD({ stockActual: 6, stockMinimo: 5 }))).toBe(false);
    expect(service.esCritico(repBD({ stockActual: 0, stockMinimo: 5, estado: 'inactivo' }))).toBe(false);
  });
  test('listar criticos=1 filtra en memoria y contarCriticos cuenta sólo activos', async () => {
    const filas = [repBD({ id: 1, stockActual: 2 }), repBD({ id: 2, stockActual: 50 }), repBD({ id: 3, stockActual: 1, estado: 'inactivo' })];
    prisma.repuesto.findMany.mockResolvedValue(filas);
    const r = await service.listar({ criticos: true });
    expect(r.map((x) => x.rpv_id)).toEqual([1, 3].filter((id) => id === 1)); // el inactivo no es crítico
    prisma.repuesto.findMany.mockResolvedValue(filas.filter((f) => f.estado === 'activo'));
    expect(await service.contarCriticos()).toBe(1);
  });
  test('disponibles=1 pide activos con stock > 0', async () => {
    prisma.repuesto.findMany.mockResolvedValue([]);
    await service.listar({ disponibles: true });
    expect(prisma.repuesto.findMany.mock.calls[0][0].where).toMatchObject({ estado: 'activo', stockActual: { gt: 0 } });
  });
});

describe('crear / actualizar', () => {
  test('código duplicado -> 409', async () => {
    prisma.repuesto.findFirst.mockResolvedValue(repBD({ id: 2 }));
    await expect(service.crear(base)).rejects.toMatchObject({ status: 409, code: 'codigo_duplicado' });
    expect(prisma.repuesto.create).not.toHaveBeenCalled();
  });
  test('siempre nace activo', async () => {
    prisma.repuesto.findFirst.mockResolvedValue(null);
    prisma.repuesto.create.mockImplementation(async ({ data }) => repBD(data));
    await service.crear({ ...base, rpv_estado: 'inactivo' });
    expect(prisma.repuesto.create.mock.calls[0][0].data.estado).toBe('activo');
  });
  test('editar sin cambiar el código no consulta duplicados', async () => {
    prisma.repuesto.findUnique.mockResolvedValue(repBD());
    prisma.repuesto.update.mockImplementation(async ({ data }) => repBD(data));
    await service.actualizar(1, { rpv_codigo: 'REP-0001', rpv_ubicacion: 'Estante B' });
    expect(prisma.repuesto.findFirst).not.toHaveBeenCalled();
  });
  test('cambiar el código a uno usado por otro -> 409', async () => {
    prisma.repuesto.findUnique.mockResolvedValue(repBD());
    prisma.repuesto.findFirst.mockResolvedValue(repBD({ id: 2, codigo: 'REP-0002' }));
    await expect(service.actualizar(1, { rpv_codigo: 'REP-0002' })).rejects.toMatchObject({ code: 'codigo_duplicado' });
  });
});
