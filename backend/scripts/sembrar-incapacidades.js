/* Carga catálogos iniciales. Es idempotente y sólo debe ejecutarse después de prisma:deploy. */
const prisma = require('../src/config/prisma-client');

const contingencias = [
  { codigo: 'ENFERMEDAD_COMUN', nombre: 'Enfermedad común', orden: 1 },
  { codigo: 'ACCIDENTE_TRABAJO', nombre: 'Accidente de trabajo', exigeRespaldo: true, orden: 2 },
  { codigo: 'RIESGO_PROFESIONAL', nombre: 'Riesgo profesional', exigeRespaldo: true, orden: 3 },
  { codigo: 'MATERNIDAD', nombre: 'Maternidad', exigeRespaldo: true, orden: 4 },
];

async function main() {
  for (const fila of contingencias) {
    await prisma.tipoContingencia.upsert({ where: { codigo: fila.codigo }, update: fila, create: fila });
  }
  const comun = await prisma.tipoContingencia.findUnique({ where: { codigo: 'ENFERMEDAD_COMUN' } });
  const desde = new Date('2026-01-01T00:00:00.000Z');
  const existe = await prisma.reglaSubsidio.findFirst({ where: { tipoContingenciaId: comun.id, vigenteDesde: desde } });
  if (!existe) await prisma.reglaSubsidio.create({ data: { tipoContingenciaId: comun.id, vigenteDesde: desde, diasACargoEmpleador: 3, porcentajeSubsidio: 75, baseLegal: 'Valor inicial importado de INTEGRA 2.0; validar y actualizar conforme a normativa institucional.', observacion: 'Regla configurable: 3 días a cargo del empleador y 75% del salario cotizable.' } });
  console.log('Catálogos de incapacidad temporal preparados.');
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
