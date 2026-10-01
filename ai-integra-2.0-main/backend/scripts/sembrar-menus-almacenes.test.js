const { menusDeAlmacenes, sembrar } = require('./sembrar-menus-almacenes');

describe('sembrar-menus-almacenes', () => {
  it('toma solo los menús del módulo Almacenes y trae las pantallas nuevas', () => {
    const menus = menusDeAlmacenes();
    expect(menus.every((m) => m.mns_modulo_id === 15)).toBe(true);
    const rutas = menus.map((m) => m.mns_ruta);
    expect(rutas).toEqual(expect.arrayContaining([
      '/almacenes/stock', '/almacenes/transferencias', '/almacenes/kardex',
      '/almacenes/reposicion', '/almacenes/bajas', '/almacenes/proveedores',
    ]));
    expect(new Set(menus.map((m) => m.mns_id)).size).toBe(menus.length);
  });

  it('crea los que faltan, actualiza los existentes y no toca nada más', async () => {
    const prisma = { itemMenu: { findUnique: jest.fn(), upsert: jest.fn().mockResolvedValue({}) } };
    prisma.itemMenu.findUnique.mockImplementation(({ where }) => Promise.resolve(where.id === 1501 ? { id: 1501 } : null));
    const menus = menusDeAlmacenes();
    const r = await sembrar(prisma, menus);
    expect(r).toEqual({ creados: menus.length - 1, actualizados: 1 });
    expect(prisma.itemMenu.upsert).toHaveBeenCalledTimes(menus.length);
  });
});
