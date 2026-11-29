// Sincroniza qué roles ven cada opción de menú (tabla menu_rol).
//
// En menus.json una opción puede declarar `mns_roles: [ids de rol]`. Sin esa clave
// la opción queda sin restricción (la ven todos los roles del módulo) y NO se toca
// lo que haya en la base. Con la clave, la base queda exactamente con esos roles.
async function sincronizarRolesDeMenu(prisma, menuId, roles) {
  if (!Array.isArray(roles)) return;
  await prisma.menuRol.deleteMany({ where: { menuId, rolId: { notIn: roles } } });
  for (const rolId of roles) {
    await prisma.menuRol.upsert({
      where: { menuId_rolId: { menuId, rolId } },
      update: {},
      create: { menuId, rolId },
    });
  }
}

module.exports = { sincronizarRolesDeMenu };
