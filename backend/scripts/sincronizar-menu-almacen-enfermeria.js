require('dotenv').config();
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/prisma-client');
const { sincronizarRolesDeMenu } = require('../seed/menu-roles');

async function main() {
  const rows = await prisma.$queryRawUnsafe('SELECT current_database() AS base');
  if (rows[0]?.base !== 'integra') {
    throw new Error(`Base inesperada (${rows[0]?.base}); no se modificó la navegación.`);
  }

  const ruta = path.join(__dirname, '../../frontend/src/assets/data/menus.json');
  const { menus } = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  const menu = menus.find((x) => x.mns_id === 2711);
  if (!menu || menu.mns_ruta !== '/enfermeria/almacen-medicamentos') {
    throw new Error('No se encontró el menú esperado de Almacén de medicamentos de Enfermería.');
  }

  await prisma.$transaction(async (tx) => {
    const anterior = await tx.itemMenu.findUnique({ where: { id: 2608 } });
    if (anterior) {
      if (anterior.moduloId !== 5 || anterior.ruta !== '/farmacia/almacen-distribucion') {
        throw new Error('El menú 2608 ya no corresponde al cambio de Farmacia; se conservó sin modificar.');
      }
      await tx.menuRol.deleteMany({ where: { menuId: anterior.id } });
      await tx.itemMenu.delete({ where: { id: anterior.id } });
    }

    const existente = await tx.itemMenu.findUnique({ where: { id: menu.mns_id } });
    if (existente && existente.ruta !== menu.mns_ruta) {
      throw new Error(`El menú ${menu.mns_id} ya está ocupado por otra ruta; no se modificó.`);
    }
    const datos = {
      id: menu.mns_id, moduloId: menu.mns_modulo_id, nombre: menu.mns_nombre, icono: menu.mns_icono,
      ruta: menu.mns_ruta, padreId: menu.mns_padre_id, orden: menu.mns_orden, activo: menu.mns_activo,
    };
    await tx.itemMenu.upsert({ where: { id: datos.id }, update: datos, create: datos });
    await sincronizarRolesDeMenu(tx, datos.id, menu.mns_roles);
  });

  console.log('Menú de Almacén de medicamentos listo en Enfermería, base integra.');
}

main()
  .catch((error) => { console.error(error.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
