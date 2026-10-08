require('dotenv').config();
/**
 * Instala el módulo «Inventario Institucional» en una base YA SEMBRADA, sin tocar datos clínicos.
 * (El seed completo borra tablas clínicas: no lo corras sobre una base en uso.)
 *
 * Es idempotente. Hace, en orden:
 *   1. Agrega (si faltan) los roles encargado_inventario / auxiliar_inventario / consulta_inventario,
 *      el módulo «Inventario Institucional» (id 28) y sus menús a roles.json / modulos.json / menus.json,
 *      que son la fuente de verdad de la navegación (datos en inventario-institucional-navegacion.json).
 *   2. Los crea/actualiza en la base (roles, módulo, módulo_rol, menús, menu_rol).
 *   3. Crea un almacén por regional (REGIONAL LA PAZ, …); el stock se lleva por almacén.
   4. Carga el catálogo institucional (12 partidas, 4490 productos con código LINAME, unidades
 *      solicitantes y proveedores oficiales) SOLO con lo que falta; no pisa lo que ya editaste.
 *      Omítelo con --sin-catalogo.
 *
 *   node scripts/instalar-inventario-institucional.js
 *   node scripts/instalar-inventario-institucional.js --sin-catalogo
 *
 * Requisito previo: haber aplicado la migración (npx prisma migrate deploy).
 */
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/prisma-client');
const { sincronizarRolesDeMenu } = require('../seed/menu-roles');
const { REGIONALES } = require('../src/utils/inventario-institucional');

const DIR = path.join(__dirname, '../../frontend/src/assets/data');
const NAV = 'inventario-institucional-navegacion.json';
const ruta = (f) => path.join(DIR, f);
const leer = (f) => JSON.parse(fs.readFileSync(ruta(f), 'utf8'));
const escribir = (f, datos) => fs.writeFileSync(ruta(f), `${JSON.stringify(datos, null, 2)}\n`);

/** Agrega al JSON los elementos cuyo id aún no existe; no modifica los que ya están. */
function fusionarJson() {
  const nav = leer(NAV);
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

  console.log(cambios.length ? `JSON actualizados: ${cambios.join(', ')}` : 'Los JSON ya contenían el inventario institucional');
}

async function instalarEnBase() {
  const nav = leer(NAV);
  const MODULO_ID = nav.modulo.mdl_id;
  const codigos = nav.roles.map((r) => r.rls_codigo);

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

/** Un almacén por regional (REGIONAL LA PAZ, …). Si ya existen no se tocan; agrega los que falten. */
async function sembrarAlmacenes() {
  for (const r of REGIONALES) {
    const nombre = `REGIONAL ${r.toUpperCase()}`;
    await prisma.iinAlmacen.upsert({ where: { nombre }, update: {}, create: { nombre } });
  }
  console.log(`Almacenes: ${await prisma.iinAlmacen.count()} registrados`);
}

async function cargarCatalogo() {
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, '../seed/data/inventario-institucional-catalogo.json'), 'utf8'));

  for (const p of cat.partidas) {
    await prisma.iinPartida.upsert({ where: { codigo: p.codigo }, update: {}, create: p });
  }
  const partidas = new Map((await prisma.iinPartida.findMany()).map((p) => [p.codigo, p.id]));

  const existentes = new Set((await prisma.iinProducto.findMany({ select: { codigo: true } })).map((p) => p.codigo));
  const nuevos = cat.productos.filter((f) => !existentes.has(f[0])).map(([codigo, partida, nombre, concentracion, forma, unidad, grupo]) => ({
    codigo, partidaId: partidas.get(partida) ?? null, nombre, concentracion, formaFarmaceutica: forma,
    unidadPresentacion: unidad || 'Unidad', grupoProducto: grupo, stockMinimo: 0,
  }));
  for (let i = 0; i < nuevos.length; i += 500) await prisma.iinProducto.createMany({ data: nuevos.slice(i, i + 500), skipDuplicates: true });
  console.log(`Productos: ${nuevos.length} nuevos (${existentes.size} ya existían)`);

  const uni = new Set((await prisma.iinUnidad.findMany({ select: { nombre: true } })).map((x) => x.nombre));
  const nuevasUnidades = cat.unidades.filter((n) => !uni.has(n)).map((nombre) => ({ nombre }));
  if (nuevasUnidades.length) await prisma.iinUnidad.createMany({ data: nuevasUnidades, skipDuplicates: true });
  console.log(`Unidades solicitantes: ${nuevasUnidades.length} nuevas`);

  const clave = (n) => String(n).trim().toLowerCase();
  const provs = new Set((await prisma.iinProveedor.findMany({ select: { nombre: true } })).map((x) => clave(x.nombre)));
  const nuevosProv = [];
  for (const nombre of cat.proveedores) { if (!provs.has(clave(nombre))) { provs.add(clave(nombre)); nuevosProv.push({ nombre }); } }
  if (nuevosProv.length) await prisma.iinProveedor.createMany({ data: nuevosProv, skipDuplicates: true });
  console.log(`Proveedores oficiales: ${nuevosProv.length} nuevos`);
}

async function main() {
  const [{ base }] = await prisma.$queryRaw`SELECT current_database() AS base`;
  if (base !== 'integra') {
    throw new Error(`Se esperaba la base integra; conexión actual: ${base}. No se modificó la base.`);
  }
  fusionarJson();
  await instalarEnBase();
  await sembrarAlmacenes();
  if (!process.argv.includes('--sin-catalogo')) await cargarCatalogo();
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
