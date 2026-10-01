jest.mock('../../config/prisma-client', () => {
  const p = {
    salidaVehiculo: { findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    entradaVehiculo: { create: jest.fn() },
    vehiculo: { update: jest.fn() },
    $queryRaw: jest.fn(),
  };
  p.$transaction = jest.fn((fn) => fn(p));
  return p;
});

const prisma = require('../../config/prisma-client');
const service = require('./salidas-vehiculo.service');

const filaSalida = (extra = {}) => ({
  id: 5, asignacionId: 10, fechaHoraSalida: new Date(), kilometrajeSalida: 45000, destino: 'Hospital', motivo: 'Traslado',
  unidadSolicitante: null, nombreAutoriza: null, valeCombustible: null, litrosCombustible: null, observaciones: null,
  estado: 'en_curso', entrada: null,
  asignacion: { vehiculoId: 1, conductorId: 2, vehiculo: { placa: 'ABC-123', marca: 'T', modelo: 'H' }, conductor: { nombreCompleto: 'Juan', categoriaLicencia: 'B' } },
  ...extra,
});
const entradaSalida = { slv_asignacion_id: 10, slv_kilometraje_salida: 45000, slv_destino: 'Hospital', slv_motivo: 'Traslado' };

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation((fn) => fn(prisma));
  prisma.salidaVehiculo.findUnique.mockResolvedValue(filaSalida());
});

describe('crear salida (HU-13)', () => {
  const asigRaw = () => [{ asv_id: 10, asv_vehiculo_id: 1, asv_estado: 'activa' }];

  test('camino feliz', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(asigRaw()).mockResolvedValueOnce([{ veh_id: 1, veh_kilometraje: 45000 }]);
    prisma.salidaVehiculo.findFirst.mockResolvedValue(null);
    prisma.salidaVehiculo.create.mockResolvedValue({ id: 5 });
    const r = await service.crear({ ...entradaSalida, slv_litros_combustible: '20,5' }, { usuarioId: '3' });
    const data = prisma.salidaVehiculo.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ asignacionId: 10, kilometrajeSalida: 45000, litrosCombustible: 20.5, usuarioRegistroId: 3 });
    expect(r.slv_id).toBe(5);
  });
  test('el km de salida no puede ser menor al del vehículo', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(asigRaw()).mockResolvedValueOnce([{ veh_id: 1, veh_kilometraje: 46000 }]);
    await expect(service.crear(entradaSalida, { usuarioId: 1 })).rejects.toMatchObject({ code: 'kilometraje_invalido' });
    expect(prisma.salidaVehiculo.create).not.toHaveBeenCalled();
  });
  test('una sola salida en curso por asignación', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(asigRaw()).mockResolvedValueOnce([{ veh_id: 1, veh_kilometraje: 45000 }]);
    prisma.salidaVehiculo.findFirst.mockResolvedValue({ id: 9 });
    await expect(service.crear(entradaSalida, { usuarioId: 1 })).rejects.toMatchObject({ code: 'salida_en_curso', status: 409 });
  });
  test('asignación cerrada -> 409', async () => {
    prisma.$queryRaw.mockResolvedValueOnce([{ asv_id: 10, asv_vehiculo_id: 1, asv_estado: 'finalizada' }]);
    await expect(service.crear(entradaSalida, { usuarioId: 1 })).rejects.toMatchObject({ code: 'asignacion_no_activa' });
  });
  test('destino y motivo son obligatorios', async () => {
    await expect(service.crear({ ...entradaSalida, slv_destino: ' ' }, { usuarioId: 1 })).rejects.toMatchObject({ status: 400 });
  });
});

describe('registrar entrada (HU-14)', () => {
  const salidaRaw = (extra = {}) => [{ slv_id: 5, slv_estado: 'en_curso', slv_kilometraje_salida: 45000, slv_asignacion_id: 10, ...extra }];

  test('cierra la salida y sube el km del vehículo', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(salidaRaw()).mockResolvedValueOnce([{ asv_vehiculo_id: 1 }]).mockResolvedValueOnce([{ veh_id: 1, veh_kilometraje: 45000 }]);
    await service.registrarEntrada(5, { etv_kilometraje_entrada: 45120 }, { usuarioId: 1 });
    expect(prisma.salidaVehiculo.update).toHaveBeenCalledWith({ where: { id: 5 }, data: { estado: 'finalizada' } });
    expect(prisma.vehiculo.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { kilometraje: 45120 } });
  });
  test('nunca baja el km del vehículo (si se corrigió hacia arriba durante la salida)', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(salidaRaw()).mockResolvedValueOnce([{ asv_vehiculo_id: 1 }]).mockResolvedValueOnce([{ veh_id: 1, veh_kilometraje: 50000 }]);
    await service.registrarEntrada(5, { etv_kilometraje_entrada: 45120 }, { usuarioId: 1 });
    expect(prisma.vehiculo.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { kilometraje: 50000 } });
  });
  test('km de entrada menor al de salida -> error', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(salidaRaw());
    await expect(service.registrarEntrada(5, { etv_kilometraje_entrada: 44000 }, { usuarioId: 1 })).rejects.toMatchObject({ code: 'kilometraje_invalido' });
    expect(prisma.entradaVehiculo.create).not.toHaveBeenCalled();
  });
  test('salida ya cerrada -> 409', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(salidaRaw({ slv_estado: 'finalizada' }));
    await expect(service.registrarEntrada(5, { etv_kilometraje_entrada: 46000 }, { usuarioId: 1 })).rejects.toMatchObject({ code: 'salida_cerrada' });
  });
});
