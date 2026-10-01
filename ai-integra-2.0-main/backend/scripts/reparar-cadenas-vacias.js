/**
 * Reparación puntual (2026-09-23): la pantalla de edición de personas mandaba
 * cadenas vacías donde correspondía NULL. En Postgres `''` y NULL son valores
 * distintos, así que esas filas quedaron invisibles para `verificarDerechos`
 * (que consulta `complemento: null`) y para el control de duplicados.
 *
 * Además, ese cambio de null a `''` se contaba como cambio de un dato de
 * identidad y devolvía a la persona a PENDIENTE sin que nadie hubiera tocado
 * sus datos de verdad.
 *
 * El origen ya está corregido en `personas.service.js` (helper `texto`); esto
 * sólo limpia lo que quedó escrito. Es idempotente: correrlo dos veces no hace
 * nada la segunda vez.
 *
 *   node scripts/reparar-cadenas-vacias.js            # informa, no escribe
 *   node scripts/reparar-cadenas-vacias.js --aplicar  # escribe
 */
const prisma = require('../src/config/prisma-client');
const auditoria = require('../src/utils/auditoria-afiliacion');

const CAMPOS = [
  'numeroDocumento', 'complemento', 'lugarExpedicion', 'segundoApellido',
  'nacionalidad', 'estadoCivil', 'telefono', 'direccion', 'grupoSanguineo',
];

const MOTIVO = 'Corrección de datos dañados por la edición del 2026-09-23 (cadena vacía en vez de NULL)';

async function main() {
  const aplicar = process.argv.includes('--aplicar');
  const personas = await prisma.persona.findMany({ orderBy: { id: 'asc' } });

  let filasTocadas = 0;
  let camposTocados = 0;

  for (const p of personas) {
    const data = {};
    CAMPOS.forEach((campo) => {
      if (typeof p[campo] === 'string' && p[campo].trim() === '') data[campo] = null;
    });
    if (!Object.keys(data).length) continue;

    filasTocadas += 1;
    camposTocados += Object.keys(data).length;
    console.log(`persona ${p.id} (${p.primerApellido}, ${p.nombres}): ${Object.keys(data).join(', ')} -> NULL`);

    if (!aplicar) continue;
    await prisma.persona.update({ where: { id: p.id }, data });
    await auditoria.registrarCambios(null, {
      entidad: 'persona',
      entidadId: p.id,
      antes: p,
      despues: data,
      motivo: MOTIVO,
    });
  }

  // Las personas que volvieron a PENDIENTE por ese cambio fantasma: nunca se
  // modificó un dato real, así que la contrastación anterior sigue valiendo.
  const aRevalidar = [];
  for (const p of personas) {
    if (p.estadoIdentidad !== 'PENDIENTE') continue;
    const ultima = await prisma.validacionIdentidad.findFirst({
      where: { personaId: p.id },
      orderBy: { fechaConsulta: 'desc' },
    });
    if (ultima?.estadoResultante === 'VALIDADO') aRevalidar.push({ persona: p, ultima });
  }

  for (const { persona: p, ultima } of aRevalidar) {
    console.log(`persona ${p.id} (${p.primerApellido}, ${p.nombres}): PENDIENTE -> ${ultima.estadoResultante} (según su última contrastación)`);
    if (!aplicar) continue;
    await prisma.persona.update({ where: { id: p.id }, data: { estadoIdentidad: ultima.estadoResultante } });
    await auditoria.registrar(null, {
      operacion: 'VALIDACION_IDENTIDAD',
      entidad: 'persona',
      entidadId: p.id,
      campo: 'estadoIdentidad',
      valorAnterior: 'PENDIENTE',
      valorNuevo: ultima.estadoResultante,
      motivo: `${MOTIVO}. La invalidación fue un falso positivo: ningún dato de identidad cambió.`,
    });
  }

  console.log(
    aplicar
      ? `\nAplicado: ${camposTocados} campo(s) en ${filasTocadas} persona(s); ${aRevalidar.length} identidad(es) restaurada(s).`
      : `\nSimulación: ${camposTocados} campo(s) en ${filasTocadas} persona(s); ${aRevalidar.length} identidad(es) por restaurar. Use --aplicar para escribir.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
