jest.mock('../../config/prisma-client', () => ({
  rol: { findMany: jest.fn(), findUnique: jest.fn() },
  farmadocPermiso: { findMany: jest.fn(), upsert: jest.fn((a) => a) },
  $transaction: jest.fn((ops) => Promise.all(ops)),
}));
const prisma = require('../../config/prisma-client');
const service = require('./roles.service');

beforeEach(() => { jest.clearAllMocks(); prisma.farmadocPermiso.findMany.mockResolvedValue([]); });

describe('roles.service', () => {
  it('el rol admin no se puede modificar', async () => {
    prisma.rol.findUnique.mockResolvedValue({ id: 1, codigo: 'admin' });
    await expect(service.guardar(1, { permisos: {} })).rejects.toMatchObject({ status: 403, code: 'rol_protegido' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('guarda una fila por módulo conocido; lo no marcado queda en false', async () => {
    prisma.rol.findUnique.mockResolvedValue({ id: 4, codigo: 'farmaceutico' });
    await service.guardar(4, { permisos: { movimientos: { ver: true, crear: true }, modulo_inventado: { ver: true } } });
    const filas = prisma.farmadocPermiso.upsert.mock.calls.map((c) => c[0].create);
    expect(filas.map((f) => f.modulo).sort()).toEqual(['catalogo_insumos', 'movimientos', 'notificaciones', 'organizacion', 'reportes']);
    expect(filas.find((f) => f.modulo === 'movimientos')).toMatchObject({ ver: true, crear: true, editar: false, eliminar: false });
    expect(filas.find((f) => f.modulo === 'reportes')).toMatchObject({ ver: false });
  });

  it('rechaza valores que no sean booleanos (evita "false" como string = truthy)', async () => {
    prisma.rol.findUnique.mockResolvedValue({ id: 4, codigo: 'farmaceutico' });
    await expect(service.guardar(4, { permisos: { movimientos: { ver: 'false' } } })).rejects.toMatchObject({ status: 400 });
  });

  it('404 si el rol no existe; 400 si falta la matriz', async () => {
    prisma.rol.findUnique.mockResolvedValue(null);
    await expect(service.guardar(99, { permisos: {} })).rejects.toMatchObject({ status: 404 });
    prisma.rol.findUnique.mockResolvedValue({ id: 4, codigo: 'farmaceutico' });
    await expect(service.guardar(4, {})).rejects.toMatchObject({ status: 400 });
  });
});
