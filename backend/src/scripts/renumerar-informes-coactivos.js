const prisma = require('../config/prisma-client');
const detalleMora = require('../modules/cotizaciones/detalle-mora.service');
const { anioDeFecha, formatearNumeroInformeCoactivo } = require('../modules/cotizaciones/correlativo-informe-coactivo');

async function main() {
  const informes = await prisma.informeCoactivo.findMany({
    orderBy: [{ fechaEmision: 'asc' }, { id: 'asc' }],
    select: { id: true, empresaId: true, numeroInforme: true, fechaEmision: true },
  });

  const contadoresPorAnio = new Map();
  const asignaciones = informes.map((inf) => {
    const anio = anioDeFecha(inf.fechaEmision);
    const siguiente = (contadoresPorAnio.get(anio) || 0) + 1;
    contadoresPorAnio.set(anio, siguiente);
    return {
      id: inf.id,
      empresaId: inf.empresaId,
      fechaEmision: new Date(inf.fechaEmision).toISOString().slice(0, 10),
      anterior: inf.numeroInforme,
      nuevo: formatearNumeroInformeCoactivo(siguiente, anio),
    };
  });

  const cambios = asignaciones.filter(a => a.anterior !== a.nuevo);
  if (cambios.length) {
    await prisma.$transaction(async (tx) => {
      for (const c of cambios) {
        await tx.informeCoactivo.update({
          where: { id: c.id },
          data: { numeroInforme: `__TMP_ITC_${c.id}` },
        });
      }
      for (const c of cambios) {
        await tx.informeCoactivo.update({
          where: { id: c.id },
          data: { numeroInforme: c.nuevo },
        });
      }
    });
  }

  await detalleMora.actualizarTodas();

  console.log(JSON.stringify({
    totalInformes: informes.length,
    actualizados: cambios.length,
    muestra: asignaciones,
  }, null, 2));
}

main()
  .catch((err) => {
    console.error('[RENUMERAR IC] Error:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
