/**
 * Asigna la matrícula del asegurado a las personas que todavía no la tienen.
 *
 * La matrícula se genera al registrar a la persona, así que el padrón anterior
 * a esa regla quedó sin ella. Es un dato **derivado** (fecha de nacimiento,
 * sexo e iniciales), así que recalcularlo no inventa nada; el único efecto
 * irreversible es fijar el dígito de diferenciación, que depende del orden en
 * que se procesan las colisiones. Por eso se recorre por id ascendente: el
 * registro más antiguo se queda con la clave sin dígito.
 *
 * Nunca pisa una matrícula ya asignada.
 *
 *   node scripts/generar-matriculas.js            # informa, no escribe
 *   node scripts/generar-matriculas.js --aplicar  # escribe
 */
const prisma = require('../src/config/prisma-client');
const auditoria = require('../src/utils/auditoria-afiliacion');
const { generarMatriculaUnica } = require('../src/utils/matricula');

const MOTIVO = 'Asignación de matrícula al padrón registrado antes de la regla';

async function main() {
  const aplicar = process.argv.includes('--aplicar');
  const personas = await prisma.persona.findMany({ orderBy: { id: 'asc' } });

  // Las ya asignadas cuentan como tomadas aunque esta corrida no las toque.
  const tomadas = new Set(personas.map((p) => p.matricula).filter(Boolean));
  const estaTomada = async (m) => tomadas.has(m);

  let asignadas = 0;
  const sinDatos = [];

  for (const p of personas) {
    if (p.matricula) continue;

    const matricula = await generarMatriculaUnica(p, estaTomada);
    if (!matricula) {
      sinDatos.push(p);
      continue;
    }

    tomadas.add(matricula);
    asignadas += 1;
    const apellidos = [p.primerApellido, p.segundoApellido].filter(Boolean).join(' ');
    console.log(`  ${matricula}  ${apellidos}, ${p.nombres}`);

    if (!aplicar) continue;
    await prisma.persona.update({ where: { id: p.id }, data: { matricula } });
    await auditoria.registrar(null, {
      operacion: 'ACTUALIZACION',
      entidad: 'persona',
      entidadId: p.id,
      campo: 'matricula',
      valorAnterior: null,
      valorNuevo: matricula,
      motivo: MOTIVO,
    });
  }

  for (const p of sinDatos) {
    console.log(`  (sin matrícula) id ${p.id} "${p.primerApellido} ${p.nombres}": faltan datos para componerla`);
  }

  if (!asignadas && !sinDatos.length) {
    console.log('Nada que hacer: todas las personas ya tienen matrícula.');
    return;
  }
  console.log(
    aplicar
      ? `\nAplicado: ${asignadas} matrícula(s) asignada(s)${sinDatos.length ? `, ${sinDatos.length} sin datos suficientes` : ''}.`
      : `\nSimulación: ${asignadas} matrícula(s) por asignar${sinDatos.length ? `, ${sinDatos.length} sin datos suficientes` : ''}. Use --aplicar para escribir.`,
  );
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
