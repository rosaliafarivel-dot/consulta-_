/**
 * Farmadoc (HU4.4): avisa a los encargados de sucursal que todavía no enviaron el
 * movimiento del mes, cuando faltan 5 días o menos para el cierre.
 *
 * Es idempotente: cada aviso se deduplica por usuario + tipo + período, así que
 * puede correr todos los días sin repetir notificaciones.
 *
 *   node scripts/farmadoc-recordatorio-cierre.js
 *
 * Programarlo una vez al día (cron: `0 8 * * *`, o el Programador de Tareas de Windows).
 */
const prisma = require('../src/config/prisma-client');
const { recordatorioCierre } = require('../src/modules/farmadoc/jobs.service');

async function main() {
  const r = await recordatorioCierre();
  if (r.omitido) {
    console.log(`Faltan ${r.diasRestantes} días para el cierre: todavía no corresponde avisar.`);
    return;
  }
  console.log(`Período ${r.mes}/${r.anio} — faltan ${r.diasRestantes} día(s) para el cierre.`);
  console.log(`Sucursales sin envío: ${r.atrasadas.length ? r.atrasadas.join(', ') : 'ninguna'}.`);
  console.log(`Notificaciones nuevas: ${r.creadas}.`);
  if (r.sinEncargado.length) console.log(`Sin encargado asignado (nadie recibe el aviso): ${r.sinEncargado.join(', ')}.`);
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
