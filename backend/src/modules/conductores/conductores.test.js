jest.mock('../../config/prisma-client', () => ({
  conductor: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
  asignacionVehiculo: { count: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./conductores.service');

const base = {
  cnd_nombre_completo: ' Juan Pérez ', cnd_ci: '12345678', cnd_numero_licencia: 'lic-001',
  cnd_categoria_licencia: 'b', cnd_fecha_vencimiento_licencia: '2027-12-31',
};
const conductorBD = (extra = {}) => ({
  id: 1, nombreCompleto: 'Juan Pérez', ci: '12345678', numeroLicencia: 'LIC-001', categoriaLicencia: 'B',
  fechaVencimientoLicencia: new Date('2027-12-31T00:00:00Z'), telefono: null, correo: null, estado: 'activo', ...extra,
});

beforeEach(() => jest.resetAllMocks());

describe('normalizarConductor', () => {
  test('normaliza licencia y categoría a mayúsculas', () => {
    expect(service.normalizarConductor(base)).toMatchObject({ nombreCompleto: 'Juan Pérez', numeroLicencia: 'LIC-001', categoriaLicencia: 'B' });
  });
  test('rechaza categoría inválida, correo inválido y fecha inválida', () => {
    expect(() => service.normalizarConductor({ ...base, cnd_categoria_licencia: 'Z' })).toThrow('categoría');
    expect(() => service.normalizarConductor({ ...base, cnd_correo: 'no-es-correo' })).toThrow('correo');
    expect(() => service.normalizarConductor({ ...base, cnd_fecha_vencimiento_licencia: '31-12-2027' })).toThrow('AAAA-MM-DD');
  });
});

describe('crear / actualizar', () => {
  test('cédula duplicada -> 409', async () => {
    prisma.conductor.findFirst.mockResolvedValueOnce(conductorBD({ id: 2 }));
    await expect(service.crear(base)).rejects.toMatchObject({ status: 409, code: 'ci_duplicada' });
    expect(prisma.conductor.create).not.toHaveBeenCalled();
  });
  test('licencia duplicada -> 409', async () => {
    prisma.conductor.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(conductorBD({ id: 2 }));
    await expect(service.crear(base)).rejects.toMatchObject({ code: 'licencia_duplicada' });
  });
  test('editar sin cambiar cédula ni licencia no dispara la verificación de duplicados', async () => {
    prisma.conductor.findUnique.mockResolvedValue(conductorBD());
    prisma.conductor.update.mockImplementation(async ({ data }) => conductorBD(data));
    await service.actualizar(1, { cnd_ci: '12345678', cnd_telefono: '70011111' });
    expect(prisma.conductor.findFirst).not.toHaveBeenCalled();
  });
});

describe('cambiarEstado', () => {
  test('no desactiva a un conductor con asignación activa', async () => {
    prisma.conductor.findUnique.mockResolvedValue(conductorBD());
    prisma.asignacionVehiculo.count.mockResolvedValue(1);
    await expect(service.cambiarEstado(1, 'inactivo')).rejects.toMatchObject({ code: 'conductor_con_asignacion' });
    expect(prisma.conductor.update).not.toHaveBeenCalled();
  });
  test('activar no consulta asignaciones', async () => {
    prisma.conductor.findUnique.mockResolvedValue(conductorBD({ estado: 'inactivo' }));
    prisma.conductor.update.mockImplementation(async ({ data }) => conductorBD(data));
    const r = await service.cambiarEstado(1, 'activo');
    expect(r.cnd_estado).toBe('activo');
    expect(prisma.asignacionVehiculo.count).not.toHaveBeenCalled();
  });
});

describe('listar disponibles', () => {
  test('filtra activos, licencia vigente y sin asignación activa', async () => {
    prisma.conductor.findMany.mockResolvedValue([]);
    await service.listar({ disponibles: true });
    const where = prisma.conductor.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ estado: 'activo', asignaciones: { none: { estado: 'activa' } } });
    expect(where.fechaVencimientoLicencia.gte).toBeInstanceOf(Date);
  });
});

describe('mapConductor', () => {
  test('marca la licencia vencida', () => {
    expect(service.mapConductor(conductorBD({ fechaVencimientoLicencia: new Date('2020-01-01T00:00:00Z') })).cnd_licencia_vencida).toBe(true);
    expect(service.mapConductor(conductorBD()).cnd_licencia_vencida).toBe(false);
  });
});
