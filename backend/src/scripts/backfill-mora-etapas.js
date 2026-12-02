const prisma = require('../config/prisma-client');
const detalleMora = require('../modules/cotizaciones/detalle-mora.service');

async function main() {
  const antes = await detalleMora.consultar({});
  const avance = await detalleMora.avanzarEtapasAutomaticas();
  await detalleMora.actualizarTodas();
  const despues = await detalleMora.consultar({});

  console.log(JSON.stringify({
    antes: antes.distribucion,
    generados: avance,
    despues: despues.distribucion,
  }, null, 2));
}

main()
  .catch((err) => {
    console.error('[BACKFILL MORA] Error:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
