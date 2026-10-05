#!/usr/bin/env node
/**
 * Registra (o actualiza) SOLO las entradas de menú del módulo Almacenes (módulo 15) en una base ya
 * existente, sin correr el seed completo (que también toca usuarios, roles y datos de demostración).
 * Es idempotente: se puede ejecutar las veces que haga falta.
 *
 *   node scripts/sembrar-menus-almacenes.js
 */
const fs = require('fs');
const path = require('path');

const ARCHIVO = path.resolve(__dirname, '../../frontend/src/assets/data/menus.json');
const MODULO_ALMACENES = 15;

function menusDeAlmacenes(ruta = ARCHIVO) {
  const { menus } = JSON.parse(fs.readFileSync(ruta, 'utf-8'));
  return menus.filter((m) => m.mns_modulo_id === MODULO_ALMACENES);
}

async function sembrar(prisma, menus) {
  let creados = 0;
  let actualizados = 0;
  for (const m of menus) {
    const datos = {
      moduloId: m.mns_modulo_id, nombre: m.mns_nombre, icono: m.mns_icono, ruta: m.mns_ruta,
      padreId: m.mns_padre_id, orden: m.mns_orden, activo: m.mns_activo, grupo: m.mns_grupo ?? null,
    };
    const existe = await prisma.itemMenu.findUnique({ where: { id: m.mns_id } });
    await prisma.itemMenu.upsert({ where: { id: m.mns_id }, update: datos, create: { id: m.mns_id, ...datos } });
    if (existe) actualizados += 1; else creados += 1;
  }
  return { creados, actualizados };
}

async function main() {
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient();
  try {
    const r = await sembrar(prisma, menusDeAlmacenes());
    console.log(`Menús de Almacenes: ${r.creados} creados, ${r.actualizados} actualizados.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => { console.error(`Error: ${err.message}`); process.exit(1); });
}

module.exports = { menusDeAlmacenes, sembrar };
