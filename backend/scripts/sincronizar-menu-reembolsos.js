require('dotenv').config();
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/prisma-client');
const { sincronizarRolesDeMenu } = require('../seed/menu-roles');

async function main() {
  const rows = await prisma.$queryRawUnsafe('SELECT current_database() AS base');
  if (rows[0]?.base !== 'integra') throw new Error(`Base inesperada (${rows[0]?.base}); no se modificó navegación.`);
  const file = path.join(__dirname, '../../frontend/src/assets/data/inventario-institucional-navegacion.json');
  const nav = JSON.parse(fs.readFileSync(file, 'utf8'));
  const entry = nav.menus.find((x) => x.mns_id === 2809);
  if (!entry) throw new Error('No existe el menú 2809 en la navegación del Inventario Institucional.');
  const data = {
    id: entry.mns_id, moduloId: entry.mns_modulo_id, nombre: entry.mns_nombre, icono: entry.mns_icono,
    ruta: entry.mns_ruta, padreId: entry.mns_padre_id, orden: entry.mns_orden, activo: entry.mns_activo,
  };
  await prisma.itemMenu.upsert({ where: { id: data.id }, update: data, create: data });
  await sincronizarRolesDeMenu(prisma, data.id, entry.mns_roles);
  console.log('Menú Reembolsos listo en la base integra.');
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
