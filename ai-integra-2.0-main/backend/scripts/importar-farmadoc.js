/**
 * Importa a Integra los datos del sistema Farmadoc (PHP/MySQL): departamentos, sucursales,
 * categorías e insumos (con sus mismos ids), usuarios, permisos por rol, movimientos mensuales con
 * su detalle, notificaciones y el historial de accesos. Los datos ya vienen convertidos en
 * `integra/src/assets/data/farmadoc.json`.
 *
 * A diferencia de `npm run seed`, NO vacía ni reescribe nada más: sólo toca las tablas
 * `farmadoc_*`, los usuarios que migra (id = 1000 + id original) y el rol "Supervisor de Farmacia".
 * Es idempotente: se puede correr de nuevo sin duplicar.
 *
 * Orden recomendado en una base existente:
 *   1. npx prisma migrate deploy
 *   2. node scripts/sincronizar-navegacion.js --aplicar     # registra el módulo Farmadoc y sus menús
 *   3. node scripts/importar-farmadoc.js --aplicar
 *
 *   node scripts/importar-farmadoc.js            # informa y busca conflictos, no escribe
 *   node scripts/importar-farmadoc.js --aplicar  # importa
 */
require('dotenv').config();
const prisma = require('../src/config/prisma-client');
const { importarFarmadoc, verificarConflictos, leerDatosFarmadoc } = require('../src/modules/farmadoc/farmadoc.importar');

async function main() {
  const aplicar = process.argv.includes('--aplicar');
  const datos = leerDatosFarmadoc();

  console.log('Datos a importar:');
  for (const k of ['departamentos', 'sucursales', 'categorias', 'insumos', 'usuarios', 'movimientos', 'notificaciones', 'auditoria']) {
    console.log(`  ${k.padEnd(15)} ${datos[k].length}`);
  }
  const sinSucursal = datos.usuarios.filter((u) => u.fdu_sucursal_id === null).map((u) => u.srs_usuario);
  if (sinSucursal.length) console.log(`Usuarios que quedan SIN sucursal asignada (asígnalos a mano): ${sinSucursal.join(', ')}`);
  const cambiar = datos.usuarios.filter((u) => u.fdu_debe_cambiar_password).length;
  console.log(`Usuarios marcados para cambiar contraseña: ${cambiar} de ${datos.usuarios.length}`);

  const conflictos = await verificarConflictos(prisma, datos);
  if (conflictos.length) {
    console.error('\nCONFLICTOS (no se importa nada hasta resolverlos):');
    conflictos.forEach((c) => console.error('  - ' + c));
    process.exitCode = 1;
    return;
  }
  console.log('Sin conflictos con los usuarios existentes.');

  if (!aplicar) {
    console.log('\nNo se escribió nada. Vuelve a correrlo con --aplicar para importar.');
    return;
  }
  await importarFarmadoc(prisma, datos);
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
