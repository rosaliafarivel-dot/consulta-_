const { sincronizarRolesDeMenu } = require('./menu-roles');

const fakePrisma = () => ({ menuRol: { deleteMany: jest.fn(), upsert: jest.fn() } });

describe('sincronizarRolesDeMenu', () => {
  test('sin mns_roles no toca nada (la opción queda como esté)', async () => {
    const p = fakePrisma();
    await sincronizarRolesDeMenu(p, 10, undefined);
    expect(p.menuRol.deleteMany).not.toHaveBeenCalled();
    expect(p.menuRol.upsert).not.toHaveBeenCalled();
  });

  test('con roles deja exactamente esos: quita los demás y agrega los que faltan', async () => {
    const p = fakePrisma();
    await sincronizarRolesDeMenu(p, 2308, [8, 9]);
    expect(p.menuRol.deleteMany).toHaveBeenCalledWith({ where: { menuId: 2308, rolId: { notIn: [8, 9] } } });
    expect(p.menuRol.upsert).toHaveBeenCalledTimes(2);
    expect(p.menuRol.upsert).toHaveBeenCalledWith({
      where: { menuId_rolId: { menuId: 2308, rolId: 9 } }, update: {}, create: { menuId: 2308, rolId: 9 },
    });
  });
});
