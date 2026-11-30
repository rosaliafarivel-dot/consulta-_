jest.mock('../../config/prisma-client', () => {
  const p = {
    mantenimiento: { findFirst: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
    mantenimientoRepuesto: { findUnique: jest.fn(), create: jest.fn() },
    repuesto: { update: jest.fn() },
    taller: { findUnique: jest.fn() },
    vehiculo: { update: jest.fn() },
    usuario: { findMany: jest.fn() },
    $queryRaw: jest.fn(),
  };
  p.$transaction = jest.fn((fn) => fn(p));
  return p;
});

const prisma = require('../../config/prisma-client');
const service = require('./mantenimientos-vehiculo.service');

const mantBD = (extra = {}) => ({
  id: 7, vehiculoId: 1, tallerId: 2, tipo: 'preventivo', descripcion: 'Cambio de aceite', fechaIngreso: new Date(), kilometrajeIngreso: 45000,
  fechaSalida: null, costoManoObra: null, estado: 'en_proceso', usuarioRegistroId: 3,
  vehiculo: { placa: 'ABC-123', marca: 'Toyota', modelo: 'Hilux' }, taller: { nombre: 'Taller Interno' }, repuestos: [], ...extra,
});
const entrada = { mtv_vehiculo_id: 1, mtv_taller_id: 2, mtv_tipo: 'preventivo', mtv_descripcion: 'Cambio de aceite', mtv_kilometraje_ingreso: 45100 };
const vehRaw = (extra = {}) => [{ veh_id: 1, veh_estado: 'disponible', veh_kilometraje: 45000, ...extra }];

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation((fn) => fn(prisma));
  prisma.mantenimiento.findUnique.mockResolvedValue({ ...mantBD(), repuestos: [] });
  prisma.usuario.findMany.mockResolvedValue([]);
});

describe('costos y días abiertos', () => {
  test('costoRepuestos suma cantidad × costo congelado y redondea a 2 decimales', () => {
    expect(service.costoRepuestos([{ cantidad: 2, costoUnitarioMomento: '45.00' }, { cantidad: 1, costoUnitarioMomento: '180.00' }])).toBe(270);
    expect(service.costoRepuestos([{ cantidad: 3, costoUnitarioMomento: '10.333' }])).toBe(31);
  });
  test('mapMantenimiento: total = mano de obra + repuestos; prolongado a partir de 15 días', () => {
    const viejo = new Date(Date.now() - 16 * 86400000);
    const m = service.mapMantenimiento(mantBD({ fechaIngreso: viejo, costoManoObra: '150.00', repuestos: [{ cantidad: 2, costoUnitarioMomento: '45.00' }] }));
    expect(m).toMatchObject({ mtv_costo_repuestos: 90, mtv_costo_mano_obra: 150, mtv_costo_total: 240, mtv_prolongado: true, mtv_dias_abierto: 16 });
    const reciente = service.mapMantenimiento(mantBD({ fechaIngreso: new Date(Date.now() - 14 * 86400000) }));
    expect(reciente.mtv_prolongado).toBe(false);
  });
  test('un mantenimiento finalizado no tiene días abiertos ni es prolongado', () => {
    const m = service.mapMantenimiento(mantBD({ estado: 'finalizado', fechaIngreso: new Date('2020-01-01') }));
    expect(m).toMatchObject({ mtv_dias_abierto: null, mtv_prolongado: false });
  });
});

describe('crear mantenimiento (HU-18)', () => {
  test('camino feliz: deja el vehículo en_mantenimiento y sube su km', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(vehRaw());
    prisma.mantenimiento.findFirst.mockResolvedValue(null);
    prisma.taller.findUnique.mockResolvedValue({ id: 2, estado: 'activo' });
    prisma.mantenimiento.create.mockResolvedValue({ id: 7 });
    const r = await service.crear(entrada, { usuarioId: '3' });
    expect(prisma.mantenimiento.create.mock.calls[0][0].data).toMatchObject({ vehiculoId: 1, tallerId: 2, tipo: 'preventivo', kilometrajeIngreso: 45100, usuarioRegistroId: 3 });
    expect(prisma.vehiculo.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { estado: 'en_mantenimiento', kilometraje: 45100 } });
    expect(r.mtv_id).toBe(7);
  });
  test('permite un vehículo en_mantenimiento sin mantenimiento abierto (huérfano)', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(vehRaw({ veh_estado: 'en_mantenimiento' }));
    prisma.mantenimiento.findFirst.mockResolvedValue(null);
    prisma.taller.findUnique.mockResolvedValue({ id: 2, estado: 'activo' });
    prisma.mantenimiento.create.mockResolvedValue({ id: 8 });
    await expect(service.crear(entrada, { usuarioId: 3 })).resolves.toBeTruthy();
  });
  test.each([
    ['vehículo asignado', () => prisma.$queryRaw.mockResolvedValueOnce(vehRaw({ veh_estado: 'asignado' })), 'vehiculo_asignado'],
    ['vehículo inexistente', () => prisma.$queryRaw.mockResolvedValueOnce([]), 'vehiculo_no_encontrado'],
    ['km de ingreso menor al actual', () => prisma.$queryRaw.mockResolvedValueOnce(vehRaw({ veh_kilometraje: 50000 })), 'kilometraje_invalido'],
  ])('rechaza: %s', async (_n, preparar, code) => {
    preparar();
    prisma.mantenimiento.findFirst.mockResolvedValue(null);
    prisma.taller.findUnique.mockResolvedValue({ id: 2, estado: 'activo' });
    await expect(service.crear(entrada, { usuarioId: 3 })).rejects.toMatchObject({ code });
    expect(prisma.mantenimiento.create).not.toHaveBeenCalled();
  });
  test('ya tiene un mantenimiento abierto -> 409', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(vehRaw());
    prisma.mantenimiento.findFirst.mockResolvedValue({ id: 99 });
    await expect(service.crear(entrada, { usuarioId: 3 })).rejects.toMatchObject({ code: 'mantenimiento_en_curso', status: 409 });
  });
  test('taller inactivo o inexistente', async () => {
    prisma.$queryRaw.mockResolvedValue(vehRaw());
    prisma.mantenimiento.findFirst.mockResolvedValue(null);
    prisma.taller.findUnique.mockResolvedValueOnce({ id: 2, estado: 'inactivo' });
    await expect(service.crear(entrada, { usuarioId: 3 })).rejects.toMatchObject({ code: 'taller_inactivo' });
    prisma.taller.findUnique.mockResolvedValueOnce(null);
    await expect(service.crear(entrada, { usuarioId: 3 })).rejects.toMatchObject({ code: 'taller_no_encontrado' });
  });
  test('valida tipo, descripción y longitud', async () => {
    await expect(service.crear({ ...entrada, mtv_tipo: 'otro' }, {})).rejects.toMatchObject({ status: 400 });
    await expect(service.crear({ ...entrada, mtv_descripcion: '  ' }, {})).rejects.toMatchObject({ status: 400 });
    await expect(service.crear({ ...entrada, mtv_descripcion: 'x'.repeat(1001) }, {})).rejects.toMatchObject({ status: 400 });
  });
});

describe('registrar repuesto (HU-19)', () => {
  const mantRaw = (estado = 'en_proceso') => [{ mtv_id: 7, mtv_estado: estado }];
  const repRaw = (extra = {}) => [{ rpv_id: 5, rpv_nombre: 'Filtro', rpv_stock_actual: 10, rpv_costo_unitario: '45.00', rpv_estado: 'activo', ...extra }];
  const datos = { rpv_id: 5, mrv_cantidad: '3' };

  test('camino feliz: congela el costo y descuenta el stock', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(mantRaw()).mockResolvedValueOnce(repRaw());
    prisma.mantenimientoRepuesto.findUnique.mockResolvedValue(null);
    await service.registrarRepuesto(7, datos, { usuarioId: 3 });
    expect(prisma.mantenimientoRepuesto.create.mock.calls[0][0].data).toMatchObject({ mantenimientoId: 7, repuestoId: 5, cantidad: 3, costoUnitarioMomento: '45.00', usuarioRegistroId: 3 });
    expect(prisma.repuesto.update).toHaveBeenCalledWith({ where: { id: 5 }, data: { stockActual: { decrement: 3 } } });
  });
  test('puede usar exactamente todo el stock', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(mantRaw()).mockResolvedValueOnce(repRaw({ rpv_stock_actual: 3 }));
    prisma.mantenimientoRepuesto.findUnique.mockResolvedValue(null);
    await expect(service.registrarRepuesto(7, datos, { usuarioId: 3 })).resolves.toBeTruthy();
  });
  test.each([
    ['mantenimiento cerrado', () => prisma.$queryRaw.mockResolvedValueOnce(mantRaw('finalizado')), 'mantenimiento_cerrado'],
    ['mantenimiento inexistente', () => prisma.$queryRaw.mockResolvedValueOnce([]), 'mantenimiento_no_encontrado'],
    ['repuesto inexistente', () => prisma.$queryRaw.mockResolvedValueOnce(mantRaw()).mockResolvedValueOnce([]), 'repuesto_no_encontrado'],
    ['repuesto inactivo', () => prisma.$queryRaw.mockResolvedValueOnce(mantRaw()).mockResolvedValueOnce(repRaw({ rpv_estado: 'inactivo' })), 'repuesto_inactivo'],
    ['stock insuficiente', () => prisma.$queryRaw.mockResolvedValueOnce(mantRaw()).mockResolvedValueOnce(repRaw({ rpv_stock_actual: 2 })), 'stock_insuficiente'],
  ])('rechaza: %s', async (_n, preparar, code) => {
    preparar();
    prisma.mantenimientoRepuesto.findUnique.mockResolvedValue(null);
    await expect(service.registrarRepuesto(7, datos, { usuarioId: 3 })).rejects.toMatchObject({ code });
    expect(prisma.repuesto.update).not.toHaveBeenCalled();
  });
  test('un repuesto no se registra dos veces en el mismo mantenimiento', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(mantRaw()).mockResolvedValueOnce(repRaw());
    prisma.mantenimientoRepuesto.findUnique.mockResolvedValue({ repuestoId: 5 });
    await expect(service.registrarRepuesto(7, datos, { usuarioId: 3 })).rejects.toMatchObject({ code: 'repuesto_duplicado', status: 409 });
    expect(prisma.repuesto.update).not.toHaveBeenCalled();
  });
  test('cantidad debe ser un entero >= 1', async () => {
    await expect(service.registrarRepuesto(7, { rpv_id: 5, mrv_cantidad: '0' }, {})).rejects.toMatchObject({ status: 400 });
    await expect(service.registrarRepuesto(7, { rpv_id: 5, mrv_cantidad: '1.5' }, {})).rejects.toMatchObject({ status: 400 });
  });
});

describe('cerrar mantenimiento (HU-20)', () => {
  const mantRaw = (estado = 'en_proceso') => [{ mtv_id: 7, mtv_vehiculo_id: 1, mtv_estado: estado }];

  test('finaliza y devuelve el vehículo al estado elegido', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(mantRaw()).mockResolvedValueOnce([{ veh_id: 1 }]);
    await service.cerrar(7, { mtv_estado_vehiculo: 'disponible', mtv_costo_mano_obra: '150,50' });
    expect(prisma.mantenimiento.update.mock.calls[0][0].data).toMatchObject({ estado: 'finalizado', costoManoObra: 150.5 });
    expect(prisma.mantenimiento.update.mock.calls[0][0].data.fechaSalida).toBeInstanceOf(Date);
    expect(prisma.vehiculo.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { estado: 'disponible' } });
  });
  test('la mano de obra es opcional (se guarda null)', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(mantRaw()).mockResolvedValueOnce([{ veh_id: 1 }]);
    await service.cerrar(7, { mtv_estado_vehiculo: 'fuera_de_servicio' });
    expect(prisma.mantenimiento.update.mock.calls[0][0].data.costoManoObra).toBeNull();
  });
  test("no se puede dejar el vehículo 'asignado' ni 'en_mantenimiento'", async () => {
    await expect(service.cerrar(7, { mtv_estado_vehiculo: 'asignado' })).rejects.toMatchObject({ code: 'estado_invalido' });
    await expect(service.cerrar(7, { mtv_estado_vehiculo: 'en_mantenimiento' })).rejects.toMatchObject({ code: 'estado_invalido' });
  });
  test('costo de mano de obra negativo -> 400', async () => {
    await expect(service.cerrar(7, { mtv_estado_vehiculo: 'disponible', mtv_costo_mano_obra: '-5' })).rejects.toMatchObject({ status: 400 });
  });
  test('no se cierra dos veces', async () => {
    prisma.$queryRaw.mockResolvedValueOnce(mantRaw('finalizado'));
    await expect(service.cerrar(7, { mtv_estado_vehiculo: 'disponible' })).rejects.toMatchObject({ code: 'mantenimiento_cerrado' });
    expect(prisma.vehiculo.update).not.toHaveBeenCalled();
  });
});

describe('vehiculosDisponibles y contarAbiertos', () => {
  test('incluye en_mantenimiento sin mantenimiento abierto', async () => {
    prisma.vehiculo.findMany = jest.fn().mockResolvedValue([]);
    await service.vehiculosDisponibles();
    const where = prisma.vehiculo.findMany.mock.calls[0][0].where;
    expect(where.OR[0]).toEqual({ estado: { in: ['disponible', 'fuera_de_servicio'] } });
    expect(where.OR[1]).toEqual({ estado: 'en_mantenimiento', mantenimientos: { none: { estado: 'en_proceso' } } });
  });
  test('contarAbiertos separa los prolongados (>= 15 días)', async () => {
    prisma.mantenimiento.count.mockResolvedValueOnce(3).mockResolvedValueOnce(1);
    expect(await service.contarAbiertos()).toEqual({ enProceso: 3, prolongados: 1 });
    const limite = prisma.mantenimiento.count.mock.calls[1][0].where.fechaIngreso.lte;
    expect(Math.round((Date.now() - limite.getTime()) / 86400000)).toBe(15);
  });
});
