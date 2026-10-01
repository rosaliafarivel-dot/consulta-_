/**
 * Da de baja a los hijos beneficiarios que superaron el límite de edad.
 *
 * Es el mismo cálculo que muestra la bandeja de vencimientos del módulo de
 * bajas (`/afiliacion/bajas`), acá como proceso para cuando se quiera
 * automatizar. **La bandeja sigue siendo el camino recomendado**: cerrar
 * derechos de salud sin que nadie mire se descubre cuando el afiliado llega a
 * atenderse y no puede.
 *
 * Un hijo deja de ser beneficiario a los 19, salvo prórroga por estudios
 * vigente, y en ningún caso pasa de los 25. Ver `src/utils/baja.js`.
 *
 * Es idempotente: sólo toca relaciones abiertas, así que volver a correrlo no
 * hace nada.
 *
 *   node scripts/dar-de-baja-por-edad.js            # informa, no escribe
 *   node scripts/dar-de-baja-por-edad.js --aplicar  # escribe
 */
const prisma = require('../src/config/prisma-client');
const { evaluarLimiteEdad } = require('../src/utils/baja');

const aISO = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);
const nombre = (p) => `${[p.primerApellido, p.segundoApellido].filter(Boolean).join(' ')}, ${p.nombres}`;

async function main() {
  const aplicar = process.argv.includes('--aplicar');
  const hoy = new Date();

  const relaciones = await prisma.relacionFamiliar.findMany({
    where: { fechaFin: null, parentesco: 'HIJO' },
    include: { beneficiario: true },
    orderBy: { id: 'asc' },
  });

  const vencidos = relaciones
    .map((r) => ({
      relacion: r,
      evaluacion: evaluarLimiteEdad({
        parentesco: r.parentesco,
        fechaNacimiento: r.beneficiario.fechaNacimiento,
        prorrogaEstudiosHasta: r.prorrogaEstudiosHasta,
      }, hoy),
    }))
    .filter(({ evaluacion }) => evaluacion.vencido);

  if (!vencidos.length) {
    console.log('Nada que hacer: ningún hijo beneficiario superó el límite de edad.');
    return;
  }

  for (const { relacion, evaluacion } of vencidos) {
    const dias = Math.abs(evaluacion.diasParaVencer);
    console.log(`  ${nombre(relacion.beneficiario)} (nac. ${aISO(relacion.beneficiario.fechaNacimiento)})`
      + ` · venció el ${evaluacion.fechaLimite}, hace ${dias} día(s)`);

    if (!aplicar) continue;
    await prisma.$transaction(async (tx) => {
      await tx.relacionFamiliar.update({
        where: { id: relacion.id },
        data: { fechaFin: new Date(evaluacion.fechaLimite), estado: 'BAJA' },
      });
      await tx.baja.create({
        data: {
          personaId: relacion.beneficiarioPersonaId,
          tipo: 'BENEFICIARIO',
          causal: 'LIMITE_EDAD',
          fechaHechoGenerador: new Date(evaluacion.fechaLimite),
          fechaPresentacion: new Date(aISO(hoy)),
          relacionId: relacion.id,
          observacion: 'Baja automática por límite de edad (scripts/dar-de-baja-por-edad.js)',
        },
      });
    });
  }

  console.log(aplicar
    ? `\nAplicado: ${vencidos.length} beneficiario(s) dado(s) de baja por límite de edad.`
    : `\nSimulación: ${vencidos.length} beneficiario(s) por dar de baja. Use --aplicar para escribir.`);
}

main()
  .catch((e) => { console.error(e.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
