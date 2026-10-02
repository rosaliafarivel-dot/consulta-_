require('dotenv').config();
/**
 * Instala el módulo Cafetería en una base YA SEMBRADA, sin tocar datos clínicos.
 * (El seed completo borra tablas clínicas: no lo corras sobre una base en uso.)
 *
 * Es idempotente. Hace, en orden:
 *   1. Agrega (si faltan) los roles `cajero_cafeteria` y `cocina_cafeteria`, el módulo
 *      «Cafetería» (id 25) y sus menús a roles.json / modulos.json / menus.json, que son
 *      la fuente de verdad de la navegación (datos en cafeteria-navegacion.json).
 *   2. Los crea/actualiza en la base (roles, módulo, módulo_rol, menús, menu_rol).
 *   3. Con --demo, y solo si aún no hay categorías, carga datos de ejemplo.
 *
 *   node scripts/instalar-cafeteria.js          # roles + módulo + menús
 *   node scripts/instalar-cafeteria.js --demo   # además, catálogo de ejemplo
 *
 * Requisito previo: haber aplicado la migración (npx prisma migrate deploy).
 */
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/prisma-client');
const { sincronizarRolesDeMenu } = require('../seed/menu-roles');

const DIR = path.join(__dirname, '../../frontend/src/assets/data');
const ruta = (f) => path.join(DIR, f);
const leer = (f) => JSON.parse(fs.readFileSync(ruta(f), 'utf8'));
const escribir = (f, datos) => fs.writeFileSync(ruta(f), `${JSON.stringify(datos, null, 2)}\n`);

/** Agrega al JSON los elementos cuyo id aún no existe; no modifica los que ya están. */
function fusionarJson() {
  const nav = leer('cafeteria-navegacion.json');
  const cambios = [];

  const roles = leer('roles.json');
  for (const r of nav.roles) {
    if (!roles.roles.some((x) => x.rls_id === r.rls_id || x.rls_codigo === r.rls_codigo)) { roles.roles.push(r); cambios.push(`rol ${r.rls_codigo}`); }
  }
  if (cambios.length) escribir('roles.json', roles);

  const modulos = leer('modulos.json');
  if (!modulos.modulos.some((m) => m.mdl_id === nav.modulo.mdl_id)) {
    modulos.modulos.push(nav.modulo); escribir('modulos.json', modulos); cambios.push(`módulo ${nav.modulo.mdl_nombre}`);
  }

  const menus = leer('menus.json');
  const nuevos = nav.menus.filter((n) => !menus.menus.some((m) => m.mns_id === n.mns_id));
  if (nuevos.length) { menus.menus.push(...nuevos); escribir('menus.json', menus); cambios.push(`${nuevos.length} menús`); }

  console.log(cambios.length ? `JSON actualizados: ${cambios.join(', ')}` : 'Los JSON ya contenían la cafetería');
}

async function instalarEnBase() {
  const MODULO_ID = leer('cafeteria-navegacion.json').modulo.mdl_id;
  const codigos = leer('cafeteria-navegacion.json').roles.map((r) => r.rls_codigo);

  for (const r of leer('roles.json').roles.filter((x) => codigos.includes(x.rls_codigo))) {
    const datos = { nombre: r.rls_nombre, codigo: r.rls_codigo, descripcion: r.rls_descripcion, estado: r.rls_estado };
    await prisma.rol.upsert({ where: { id: r.rls_id }, update: datos, create: { id: r.rls_id, ...datos } });
    console.log(`Rol ${r.rls_codigo} (id ${r.rls_id}) listo`);
  }

  const m = leer('modulos.json').modulos.find((x) => x.mdl_id === MODULO_ID);
  const datosModulo = {
    nombre: m.mdl_nombre, descripcion: m.mdl_descripcion, icono: m.mdl_icono, ruta: m.mdl_ruta,
    orden: m.mdl_orden, color: m.mdl_color, grupo: m.mdl_grupo ?? null, activo: m.mdl_activo,
  };
  await prisma.modulo.upsert({ where: { id: m.mdl_id }, update: datosModulo, create: { id: m.mdl_id, ...datosModulo } });
  for (const rolId of m.mdl_roles) {
    await prisma.moduloRol.upsert({ where: { moduloId_rolId: { moduloId: m.mdl_id, rolId } }, update: {}, create: { moduloId: m.mdl_id, rolId } });
  }

  const menus = leer('menus.json').menus.filter((x) => x.mns_modulo_id === MODULO_ID);
  for (const mn of menus) {
    const datos = {
      moduloId: mn.mns_modulo_id, nombre: mn.mns_nombre, icono: mn.mns_icono, ruta: mn.mns_ruta,
      padreId: mn.mns_padre_id, orden: mn.mns_orden, activo: mn.mns_activo, grupo: mn.mns_grupo ?? null,
    };
    await prisma.itemMenu.upsert({ where: { id: mn.mns_id }, update: datos, create: { id: mn.mns_id, ...datos } });
    await sincronizarRolesDeMenu(prisma, mn.mns_id, mn.mns_roles);
  }
  console.log(`Módulo ${m.mdl_nombre} listo con ${menus.length} menús`);
}

async function datosDemo() {
  if ((await prisma.cafCategoria.count()) > 0) { console.log('Ya hay categorías: no se cargan datos de ejemplo.'); return; }
  const admin = await prisma.usuario.findFirst({ where: { rol: { codigo: 'admin' } }, orderBy: { id: 'asc' } });
  if (!admin) throw new Error('No hay un usuario admin para asignar los datos de ejemplo');
  const catalogo = {
    Bebidas: [['Café americano', '8.00', 40], ['Café con leche', '10.00', 40], ['Té', '6.00', 30], ['Jugo de naranja', '12.00', 25]],
    Panadería: [['Croissant', '9.00', 20], ['Empanada de queso', '7.00', 30], ['Sándwich mixto', '18.00', 15]],
    Postres: [['Torta de chocolate (porción)', '15.00', 12], ['Brownie', '10.00', 18]],
  };
  for (const [nombre, articulos] of Object.entries(catalogo)) {
    const cat = await prisma.cafCategoria.create({ data: { nombre, usuarioId: admin.id } });
    for (const [an, precio, stock] of articulos) {
      const art = await prisma.cafArticulo.create({ data: { nombre: an, precio, stock, categoriaId: cat.id, usuarioId: admin.id } });
      await prisma.cafMovimiento.create({ data: { articuloId: art.id, usuarioId: admin.id, tipo: 'entrada', cantidad: stock, motivo: 'Stock inicial (demo)' } });
    }
  }
  console.log('Catálogo de ejemplo cargado');
}

async function main() {
  const [{ base }] = await prisma.$queryRaw`SELECT current_database() AS base`;
  if (base !== 'integra') {
    throw new Error(`Se esperaba la base integra; conexión actual: ${base}. No se modificó la base.`);
  }
  fusionarJson();
  await instalarEnBase();
  if (process.argv.includes('--demo')) await datosDemo();
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
