jest.mock('../../config/prisma-client', () => {
  const p = {
    vehiculo: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
    mantenimiento: { count: jest.fn().mockResolvedValue(0) },
    $queryRaw: jest.fn().mockResolvedValue([]),
  };
  p.$transaction = jest.fn((fn) => fn(p));
  return p;
});

const prisma = require('../../config/prisma-client');
const service = require('./vehiculos.service');

const base = {
  veh_placa: ' abc-123 ', veh_marca: 'Toyota', veh_modelo: 'Hilux', veh_anio: '2020',
  veh_tipo: 'camioneta', veh_kilometraje: '45000',
};
const vehiculoBD = (extra = {}) => ({
  id: 1, placa: 'ABC-123', marca: 'Toyota', modelo: 'Hilux', anio: 2020, tipo: 'camioneta',
  kilometraje: 45000, estado: 'disponible', ...extra,
});

beforeEach(() => jest.clearAllMocks());

describe('normalizarVehiculo', () => {
  test('recorta, pasa la placa a mayúsculas y convierte números', () => {
    const d = service.normalizarVehiculo(base);
    expect(d).toMatchObject({ placa: 'ABC-123', anio: 2020, kilometraje: 45000, tipo: 'camioneta' });
  });
  test('exige placa, marca y modelo al crear', () => {
    expect(() => service.normalizarVehiculo({ ...base, veh_marca: '  ' })).toThrow('La marca es requerido');
    const { veh_modelo, ...sinModelo } = base; // eslint-disable-line no-unused-vars
    expect(() => service.normalizarVehiculo(sinModelo)).toThrow('veh_modelo es requerido');
  });
  test('rechaza año fuera de 1980..año actual+1 y tipo desconocido', () => {
    expect(() => service.normalizarVehiculo({ ...base, veh_anio: '1979' })).toThrow('El año');
    expect(() => service.normalizarVehiculo({ ...base, veh_anio: String(new Date().getFullYear() + 2) })).toThrow('El año');
    expect(() => service.normalizarVehiculo({ ...base, veh_tipo: 'tanque' })).toThrow('tipo de vehículo');
  });
  test('ignora campos que no están en la whitelist (p. ej. veh_id, veh_creado_en)', () => {
    const d = service.normalizarVehiculo({ ...base, veh_id: 99, veh_creado_en: 'x', otro: 1 });
    expect(d).not.toHaveProperty('id');
    expect(d).not.toHaveProperty('creadoEn');
  });
  test('en modo parcial sólo valida lo enviado', () => {
    expect(service.normalizarVehiculo({ veh_color: 'Rojo' }, { parcial: true })).toEqual({ color: 'Rojo' });
  });
});

describe('crear', () => {
  test('siempre nace disponible aunque se mande otro estado', async () => {
    prisma.vehiculo.findUnique.mockResolvedValue(null);
    prisma.vehiculo.create.mockImplementation(async ({ data }) => ({ id: 7, ...data }));
    const r = await service.crear({ ...base, veh_estado: 'fuera_de_servicio' });
    expect(prisma.vehiculo.create.mock.calls[0][0].data.estado).toBe('disponible');
    expect(r.veh_estado).toBe('disponible');
  });
  test('placa duplicada -> 409', async () => {
    prisma.vehiculo.findUnique.mockResolvedValue(vehiculoBD());
    await expect(service.crear(base)).rejects.toMatchObject({ status: 409, code: 'placa_duplicada' });
  });
});

describe('actualizar', () => {
  test('el kilometraje no puede bajar', async () => {
    prisma.vehiculo.findUnique.mockResolvedValue(vehiculoBD());
    await expect(service.actualizar(1, { veh_kilometraje: 100 })).rejects.toMatchObject({ code: 'kilometraje_invalido' });
    expect(prisma.vehiculo.update).not.toHaveBeenCalled();
  });
  test('si está asignado, el estado enviado se ignora y se conserva', async () => {
    prisma.vehiculo.findUnique.mockResolvedValue(vehiculoBD({ estado: 'asignado' }));
    prisma.vehiculo.update.mockImplementation(async ({ data }) => vehiculoBD({ estado: 'asignado', ...data }));
    await service.actualizar(1, { veh_estado: 'disponible', veh_color: 'Azul' });
    expect(prisma.vehiculo.update.mock.calls[0][0].data).toEqual({ color: 'Azul' });
  });
  test('si está en mantenimiento con uno abierto, el estado enviado se ignora', async () => {
    prisma.vehiculo.findUnique.mockResolvedValue(vehiculoBD({ estado: 'en_mantenimiento' }));
    prisma.mantenimiento.count.mockResolvedValue(1);
    prisma.vehiculo.update.mockImplementation(async ({ data }) => vehiculoBD({ estado: 'en_mantenimiento', ...data }));
    await service.actualizar(1, { veh_estado: 'disponible', veh_color: 'Azul' });
    expect(prisma.vehiculo.update.mock.calls[0][0].data).toEqual({ color: 'Azul' });
  });
  test("en_mantenimiento 'huérfano' (sin mantenimiento abierto) sí admite cambio manual de estado", async () => {
    prisma.vehiculo.findUnique.mockResolvedValue(vehiculoBD({ estado: 'en_mantenimiento' }));
    prisma.mantenimiento.count.mockResolvedValue(0);
    prisma.vehiculo.update.mockImplementation(async ({ data }) => vehiculoBD(data));
    await service.actualizar(1, { veh_estado: 'disponible' });
    expect(prisma.vehiculo.update.mock.calls[0][0].data).toEqual({ estado: 'disponible' });
  });
  test("no se puede fijar 'asignado' a mano", async () => {
    prisma.vehiculo.findUnique.mockResolvedValue(vehiculoBD());
    await expect(service.actualizar(1, { veh_estado: 'asignado' })).rejects.toMatchObject({ code: 'estado_invalido' });
  });
  test('cambiar a una placa ya usada por otro vehículo -> 409', async () => {
    prisma.vehiculo.findUnique
      .mockResolvedValueOnce(vehiculoBD())                    // el actual
      .mockResolvedValueOnce(vehiculoBD({ id: 2, placa: 'XYZ-999' })); // el que ya usa la placa
    await expect(service.actualizar(1, { veh_placa: 'xyz-999' })).rejects.toMatchObject({ status: 409 });
  });
  test('vehículo inexistente -> 404', async () => {
    prisma.vehiculo.findUnique.mockResolvedValue(null);
    await expect(service.actualizar(5, { veh_color: 'x' })).rejects.toMatchObject({ status: 404 });
  });
});
