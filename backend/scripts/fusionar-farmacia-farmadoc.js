#!/usr/bin/env node
/**
 * Fusiona Farmadoc dentro de Farmacia en la NAVEGACIÓN de una base ya existente.
 *
 *  - Módulo 5 (Farmacia): lo ven también los roles de Farmadoc (13) y su descripción se actualiza.
 *  - Menús 501-505 (farmacia hospitalaria): quedan sólo para admin (1) y farmacéutico (4).
 *  - Menú 506 "Inicio (mapa)" nuevo, y menús 2601-2607 (ex Farmadoc) pasan al módulo 5 con rutas
 *    /farmacia/... (se actualizan por id: no se pierde nada).
 *  - Módulo 26 (Farmadoc) se elimina una vez que no le queda ningún menú.
 *
 * Lee los JSON de `frontend/src/assets/data` (fuente de verdad). Es idempotente.
 * No toca datos de Farmadoc (sucursales, insumos, movimientos...).
 *
 *   node scripts/fusionar-farmacia-farmadoc.js            # informa, no escribe
 *   node scripts/fusionar-farmacia-farmadoc.js --aplicar  # aplica
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const prisma = require('../src/config/prisma-client');

const DIR = path.resolve(__dirname, '../../frontend/src/assets/data');
const MODULO_FARMACIA = 5;
const MODULO_FARMADOC = 26;
const leer = (n) => JSON.parse(fs.readFileSync(path.join(DIR, n), 'utf8'));

async function main() {
  const aplicar = process.argv.includes('--aplicar');
  const m = leer('modulos.json').modulos.find((x) => x.mdl_id === MODULO_FARMACIA);
  if (!m) throw new Error('modulos.json no tiene el módulo 5 (Farmacia).');
  const menus = leer('menus.json').menus.filter((x) => x.mns_modulo_id === MODULO_FARMACIA);
  if (!menus.length) throw new Error('menus.json no tiene menús del módulo 5.');

  console.log(`Módulo ${m.mdl_id} "${m.mdl_nombre}": roles [${m.mdl_roles}], ${menus.length} opciones de menú.`);
  for (const x of menus) console.log(`  ${String(x.mns_id).padStart(4)}  ${String(x.mns_orden).padStart(2)}  ${x.mns_ruta}${Array.isArray(x.mns_roles) ? '  roles [' + x.mns_roles + ']' : ''}`);
  const huerfanos = await prisma.itemMenu.count({ where: { moduloId: MODULO_FARMADOC, id: { notIn: menus.map((x) => x.mns_id) } } });
  console.log(`Menús del módulo 26 que NO están en el JSON (se borrarían con él): ${huerfanos}`);

  if (!aplicar) {
    console.log('\nNo se escribió nada. Vuelve a correrlo con --aplicar.');
    return;
  }

  await prisma.$transaction(async (tx) => {
    const datos = {
      nombre: m.mdl_nombre, descripcion: m.mdl_descripcion, icono: m.mdl_icono, ruta: m.mdl_ruta,
      orden: m.mdl_orden, color: m.mdl_color, grupo: m.mdl_grupo ?? null, activo: m.mdl_activo,
    };
    await tx.modulo.upsert({ where: { id: m.mdl_id }, update: datos, create: { id: m.mdl_id, ...datos } });
    await tx.moduloRol.deleteMany({ where: { moduloId: m.mdl_id, rolId: { notIn: m.mdl_roles } } });
    for (const rolId of m.mdl_roles) {
      await tx.moduloRol.upsert({ where: { moduloId_rolId: { moduloId: m.mdl_id, rolId } }, update: {}, create: { moduloId: m.mdl_id, rolId } });
    }

    for (const x of menus) {
      const d = {
        moduloId: x.mns_modulo_id, nombre: x.mns_nombre, icono: x.mns_icono ?? null, ruta: x.mns_ruta,
        padreId: x.mns_padre_id ?? null, orden: x.mns_orden, activo: x.mns_activo, grupo: x.mns_grupo ?? null,
      };
      await tx.itemMenu.upsert({ where: { id: x.mns_id }, update: d, create: { id: x.mns_id, ...d } });
      if (Array.isArray(x.mns_roles)) {
        await tx.menuRol.deleteMany({ where: { menuId: x.mns_id, rolId: { notIn: x.mns_roles } } });
        for (const rolId of x.mns_roles) {
          await tx.menuRol.upsert({ where: { menuId_rolId: { menuId: x.mns_id, rolId } }, update: {}, create: { menuId: x.mns_id, rolId } });
        }
      }
    }

    // Con los menús ya reubicados, el módulo viejo queda inactivo para conservar su registro y sus datos.
    const inactivado = await tx.modulo.updateMany({ where: { id: MODULO_FARMADOC }, data: { activo: false } });
    console.log(`Módulo Farmadoc (26) desactivado, preservando su registro: ${inactivado.count ? 'sí' : 'no existía'}.`);
  });
  console.log('Navegación de Farmacia actualizada.');
}

main()
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
