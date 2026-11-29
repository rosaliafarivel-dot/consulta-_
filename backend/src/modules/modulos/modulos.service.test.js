jest.mock('../../config/prisma-client', () => ({
  itemMenu: { findMany: jest.fn() },
  modulo: { findMany: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./modulos.service');

beforeEach(() => {
  jest.clearAllMocks();
  prisma.itemMenu.findMany.mockResolvedValue([]);
});

describe('listarMenusDeModulo — menú por rol', () => {
  test('con rol: ve las opciones sin restricción y las que declaran su rol', async () => {
    await service.listarMenusDeModulo(23, 9);
    expect(prisma.itemMenu.findMany).toHaveBeenCalledWith({
      where: {
        moduloId: 23,
        activo: true,
        OR: [{ roles: { none: {} } }, { roles: { some: { rolId: 9 } } }],
      },
      orderBy: { orden: 'asc' },
    });
  });

  test('sin rol: sólo las opciones sin restricción', async () => {
    await service.listarMenusDeModulo(23);
    const { where } = prisma.itemMenu.findMany.mock.calls[0][0];
    expect(where.OR).toEqual([{ roles: { none: {} } }]);
  });

  test('el rol llega como número aunque venga como texto', async () => {
    await service.listarMenusDeModulo('5', '8');
    const { where } = prisma.itemMenu.findMany.mock.calls[0][0];
    expect(where.moduloId).toBe(5);
    expect(where.OR[1]).toEqual({ roles: { some: { rolId: 8 } } });
  });
});
