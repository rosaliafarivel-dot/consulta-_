/**
 * Farmadoc (HU6.2): una vez cerrado el mes, avisa a los supervisores/directores (roles con
 * permiso de validar movimientos) y a los encargados de las sucursales que no enviaron su
 * movimiento. Revisa siempre el MES ANTERIOR.
 *
 * Es idempotente (deduplica por usuario + tipo + período): puede correr a diario.
 *
 *   node scripts/farmadoc-alerta-atrasados.js
 *
 * Programarlo una vez al día (cron: `0 8 * * *`).
 */
const prisma = require('../src/config/prisma-client');
const { alertaAtrasados } = require('../src/modules/farmadoc/jobs.service');

async function main() {
  const r = await alertaAtrasados();
  console.log(`Período revisado: ${r.mes}/${r.anio}.`);
  console.log(`Sucursales atrasadas: ${r.atrasadas.length ? r.atrasadas.join(', ') : 'ninguna'}.`);
  console.log(`Notificaciones nuevas: ${r.creadas}.`);
  if (r.sinDirectores) console.log('ATENCIÓN: ningún rol tiene permiso de validar movimientos; los directores no recibieron aviso.');
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
