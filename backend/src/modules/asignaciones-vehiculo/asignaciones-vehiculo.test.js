jest.mock('../../config/prisma-client', () => {
  const p = {
    asignacionVehiculo: { findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    salidaVehiculo: { findFirst: jest.fn() },
    vehiculo: { update: jest.fn() },
    $queryRaw: jest.fn(),
  };
  p.$transaction = jest.fn((fn) => fn(p));
  return p;
});

const prisma = require('../../config/prisma-client');
const service = require('./asignaciones-vehiculo.service');
const { hoyISO, sumarDias } = require('../../utils/vehiculos');

const filaAsignacion = () => ({
  id: 10, vehiculoId: 1, conductorId: 2, estado: 'activa', fechaInicio: new Date(), fechaFin: null,
  observacionesInicio: null, observacionesCierre: null,
  vehiculo: { placa: 'ABC-123', marca: 'Toyota', modelo: 'Hilux' },
  conductor: { nombreCompleto: 'Juan Pérez', ci: '123' },
});
const vehiculoRaw = (estado = 'disponible') => [{ veh_id: 1, veh_placa: 'ABC-123', veh_estado: estado }];
const conductorRaw = (o = {}) => [{ cnd_id: 2, cnd_estado: 'activo', cnd_fecha_vencimiento_licencia: new Date(`${sumarDias(hoyISO(), 400)}T00:00:00Z`), ...o }];

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation((fn) => fn(prisma));
  prisma.asignacionVehiculo.findUnique.mockResolvedValue(filaAsignacion());
});

describe('crear asignación (HU-10)', () => {
  const entrada = { asv_vehiculo_id: 1, asv_conductor_id: 2 };

  test('camino feliz: crea la asignación y deja el vehículo en asignado', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(vehiculoRaw()).mockResolvedValueOnce(conductorRaw());
    prisma.asignacionVehiculo.findFirst.mockResolvedValue(null);
    prisma.asignacionVehiculo.create.mockResolvedValue({ id: 10 });
    const r = await service.crear(entrada, { usuarioId: 1 });
    expect(prisma.vehiculo.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { estado: 'asignado' } });
    expect(r.asv_id).toBe(10);
  });

  test.each([
    ['vehículo no disponible', () => prisma.$queryRaw.mockResolvedValueOnce(vehiculoRaw('en_mantenimiento')), 'vehiculo_no_disponible'],
    ['vehículo inexistente', () => prisma.$queryRaw.mockResolvedValueOnce([]), 'vehiculo_no_encontrado'],
    ['conductor inactivo', () => prisma.$queryRaw.mockResolvedValueOnce(vehiculoRaw()).mockResolvedValueOnce(conductorRaw({ cnd_estado: 'inactivo' })), 'conductor_no_activo'],
    ['licencia vencida', () => prisma.$queryRaw.mockResolvedValueOnce(vehiculoRaw()).mockResolvedValueOnce(conductorRaw({ cnd_fecha_vencimiento_licencia: new Date('2020-01-01T00:00:00Z') })), 'licencia_vencida'],
  ])('rechaza: %s', async (_n, preparar, code) => {
    preparar();
    await expect(service.crear(entrada, { usuarioId: 1 })).rejects.toMatchObject({ code });
    expect(prisma.asignacionVehiculo.create).not.toHaveBeenCalled();
  });

  test('rechaza si el vehículo o el conductor ya tienen una asignación activa', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(vehiculoRaw()).mockResolvedValueOnce(conductorRaw());
    prisma.asignacionVehiculo.findFirst.mockResolvedValue({ id: 99 });
    await expect(service.crear(entrada, { usuarioId: 1 })).rejects.toMatchObject({ code: 'asignacion_activa_existente', status: 409 });
    expect(prisma.vehiculo.update).not.toHaveBeenCalled();
  });

  test('exige vehículo y conductor válidos', async () => {
    await expect(service.crear({ asv_vehiculo_id: 'x', asv_conductor_id: 2 }, {})).rejects.toMatchObject({ status: 400 });
  });
});

describe('cerrar asignación', () => {
  test('libera el vehículo con el estado elegido', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([{ asv_id: 10, asv_vehiculo_id: 1, asv_estado: 'activa' }])
      .mockResolvedValueOnce([{ veh_id: 1 }]);
    prisma.salidaVehiculo.findFirst.mockResolvedValue(null);
    await service.cerrar(10, { asv_estado_vehiculo: 'en_mantenimiento', asv_observaciones_cierre: 'Cambio de aceite' });
    expect(prisma.asignacionVehiculo.update.mock.calls[0][0].data).toMatchObject({ estado: 'finalizada', observacionesCierre: 'Cambio de aceite' });
    expect(prisma.vehiculo.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { estado: 'en_mantenimiento' } });
  });
  test("no permite dejar el vehículo como 'asignado'", async () => {
    await expect(service.cerrar(10, { asv_estado_vehiculo: 'asignado' })).rejects.toMatchObject({ code: 'estado_invalido' });
  });
  test('bloquea el cierre si hay una salida en curso', async () => {
    prisma.$queryRaw
      .mockResolvedValueOnce([{ asv_id: 10, asv_vehiculo_id: 1, asv_estado: 'activa' }])
      .mockResolvedValueOnce([{ veh_id: 1 }]);
    prisma.salidaVehiculo.findFirst.mockResolvedValue({ id: 3 });
    await expect(service.cerrar(10, { asv_estado_vehiculo: 'disponible' })).rejects.toMatchObject({ code: 'salida_en_curso' });
    expect(prisma.vehiculo.update).not.toHaveBeenCalled();
  });
  test('una asignación ya cerrada no se vuelve a cerrar', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ asv_id: 10, asv_vehiculo_id: 1, asv_estado: 'finalizada' }]);
    await expect(service.cerrar(10, { asv_estado_vehiculo: 'disponible' })).rejects.toMatchObject({ code: 'asignacion_cerrada' });
  });
});
