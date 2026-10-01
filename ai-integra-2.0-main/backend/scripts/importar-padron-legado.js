/**
 * Importa el padrón del sistema legado (tabla `pacient` del módulo PHP/MySQL) a
 * `personas`, y deja el rastro de cada fila en `padron_legado`.
 *
 * Lee directamente el dump `.sql` (los `INSERT INTO \`pacient\``), sin necesitar
 * MySQL. No crea afiliaciones ni relaciones familiares: el legado no dice desde
 * cuándo ni con qué empleador es titular, ni de quién es beneficiario cada uno,
 * y esos datos no se inventan. `padron_legado.tipo_afiliado` y `.estado_legado`
 * conservan lo que el legado sí sabía, para armarlas cuando haya de dónde.
 *
 * Idempotente: una fila del legado ya importada (o ya rechazada) se salta.
 *
 *   node scripts/importar-padron-legado.js --dump ../aseguradoslp.sql --sin-bd
 *       Solo analiza el dump; no toca ni consulta la base.
 *   node scripts/importar-padron-legado.js --dump ../aseguradoslp.sql
 *       Simula contra la base (detecta duplicados con lo ya cargado). No escribe.
 *   node scripts/importar-padron-legado.js --dump ../aseguradoslp.sql --aplicar
 *       Escribe.
 *
 * Opciones: --rechazados salida.csv   (CSV con lo que no entra; contiene datos personales)
 *           --limite N                (procesa solo las primeras N filas, para probar)
 */
const fs = require('fs');
const readline = require('readline');
const {
  MOTIVOS_RECHAZO,
  normalizarFila,
  parsearTupla,
  columnasDeInsert,
} = require('../src/utils/padron-legado');
const { generarMatriculaUnica } = require('../src/utils/matricula');

const MOTIVO_AUDITORIA = 'Importación del padrón legado (módulo pacientes PHP/MySQL)';
const TAMANO_LOTE = 200;

function leerArgumentos(argv) {
  const valor = (nombre) => {
    const i = argv.indexOf(nombre);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  return {
    dump: valor('--dump'),
    aplicar: argv.includes('--aplicar'),
    sinBd: argv.includes('--sin-bd'),
    rechazados: valor('--rechazados'),
    limite: valor('--limite') ? Number(valor('--limite')) : null,
  };
}

/** Recorre el dump y devuelve las filas de `pacient` como objetos columna → valor. */
async function leerDump(ruta, limite) {
  const filas = [];
  const lector = readline.createInterface({ input: fs.createReadStream(ruta, { encoding: 'utf8' }), crlfDelay: Infinity });
  let columnas = null;
  for await (const linea of lector) {
    if (linea.startsWith('INSERT INTO `pacient`')) {
      columnas = columnasDeInsert(linea);
      continue;
    }
    if (!columnas) continue;
    if (!linea.startsWith('(')) {
      // Cualquier otra línea corta el bloque del INSERT (`;` ya se quitó de la tupla final).
      if (linea.trim() !== '') columnas = null;
      continue;
    }
    const valores = parsearTupla(linea);
    if (valores.length !== columnas.length) {
      throw new Error(`Fila con ${valores.length} valores y ${columnas.length} columnas: ${linea.slice(0, 80)}`);
    }
    filas.push(Object.fromEntries(columnas.map((c, i) => [c, valores[i]])));
    if (limite && filas.length >= limite) break;
  }
  return filas;
}

const claveDocumento = (d) => `${d.tipoDocumento}|${d.numeroDocumento}|${d.complemento ?? ''}`;
const mismoNombre = (a, b) => a.nombres === b.nombres && a.primerApellido === b.primerApellido;

/** Decide qué pasa con cada fila. No escribe nada. */
async function planificar(filas, { yaImportados, rechazadasPrevias = new Set(), documentos, matriculas }) {
  const importar = [];
  const rechazar = [];
  const conteoRechazo = {};
  const rechazo = (item, motivo, detalle = null, coincideConPersonaId = null) => {
    conteoRechazo[motivo] = (conteoRechazo[motivo] ?? 0) + 1;
    rechazar.push({ ...item.legado, motivo, detalle, coincideConPersonaId });
  };
  const estaTomada = async (m) => matriculas.has(m);
  const vistos = new Map(); // documento -> { legadoId, datos } dentro de esta corrida
  let saltadas = 0;

  const ordenadas = [...filas].sort((a, b) => Number(a.id) - Number(b.id));
  for (const cruda of ordenadas) {
    if (yaImportados.has(Number(cruda.id))) {
      saltadas += 1;
      continue;
    }
    const item = normalizarFila(cruda);
    if (item.rechazo) {
      rechazo(item, item.rechazo);
      continue;
    }

    const { datos } = item;
    if (datos.numeroDocumento) {
      const clave = claveDocumento(datos);
      const enBase = documentos.get(clave);
      if (enBase) {
        rechazo(item, MOTIVOS_RECHAZO.DOCUMENTO_DUPLICADO, `Ya existe la persona #${enBase} con ese documento`, enBase);
        continue;
      }
      const previo = vistos.get(clave);
      if (previo) {
        const nota = mismoNombre(previo.datos, datos) ? 'mismo nombre' : 'NOMBRE DISTINTO';
        rechazo(item, MOTIVOS_RECHAZO.DOCUMENTO_DUPLICADO, `Mismo documento que la fila legado #${previo.legadoId} (${nota})`);
        continue;
      }
      vistos.set(clave, { legadoId: item.legado.legadoId, datos });
    }

    const matricula = await generarMatriculaUnica(datos, estaTomada);
    if (matricula) matriculas.add(matricula);
    importar.push({ ...item, matricula, eraRechazada: rechazadasPrevias.has(item.legado.legadoId) });
  }
  return { importar, rechazar, conteoRechazo, saltadas };
}

const porcentaje = (n, total) => (total ? `${((n / total) * 100).toFixed(1)}%` : '0%');

function informe({ importar, rechazar, conteoRechazo, saltadas }, total) {
  console.log(`\nFilas leídas del dump:        ${total}`);
  if (saltadas) console.log(`Ya procesadas antes (saltan): ${saltadas}`);
  console.log(`Entran a personas:            ${importar.length} (${porcentaje(importar.length, total - saltadas)})`);
  const reintentos = importar.filter((r) => r.eraRechazada).length;
  if (reintentos) console.log(`   de ellas, antes rechazadas:  ${reintentos} (corregidas en el origen)`);
  console.log(`Se rechazan (van a cola):     ${rechazar.length} (${porcentaje(rechazar.length, total - saltadas)})`);
  Object.entries(conteoRechazo).sort((a, b) => b[1] - a[1]).forEach(([m, n]) => console.log(`   ${m.padEnd(22)} ${n}`));

  const cuenta = (lista, f) => lista.filter(f).length;
  console.log('\nDe las que entran:');
  console.log(`   sin documento (sin CI):        ${cuenta(importar, (r) => !r.datos.numeroDocumento)}`);
  console.log(`   sin grupo sanguíneo válido:    ${cuenta(importar, (r) => !r.datos.grupoSanguineo)}`);
  console.log(`   sin estado civil reconocido:   ${cuenta(importar, (r) => !r.datos.estadoCivil)}`);
  console.log(`   sin teléfono válido:           ${cuenta(importar, (r) => !r.datos.telefono && !r.datos.telefonoMovil)}`);
  console.log(`   sin matrícula (faltan datos):  ${cuenta(importar, (r) => !r.matricula)}`);
  console.log(`   con dígito de diferenciación:  ${cuenta(importar, (r) => r.matricula && r.matricula.length > 13)}`);
  ['TITULAR', 'BENEFICIARIO'].forEach((t) => {
    const delTipo = importar.filter((r) => r.legado.tipoAfiliado === t);
    console.log(`   ${t.padEnd(13)} ${String(delTipo.length).padStart(6)}  (estado legado ACTIVO: ${cuenta(delTipo, (r) => r.legado.estadoLegado === 'ACTIVO')}, BAJA: ${cuenta(delTipo, (r) => r.legado.estadoLegado === 'BAJA')})`);
  });

  const dupNombreDistinto = rechazar.filter((r) => r.detalle?.includes('NOMBRE DISTINTO')).length;
  if (dupNombreDistinto) {
    console.log(`\nAtención: ${dupNombreDistinto} duplicados de documento tienen NOMBRE DISTINTO. Son casos de`);
    console.log('documento mal digitado o compartido, no la misma persona repetida: revisar a mano.');
  }
}

function escribirCsv(ruta, rechazadas) {
  const escapar = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const columnas = ['legado_id', 'motivo', 'detalle', 'cedula', 'nombres', 'apellidos', 'fecha_nacimiento', 'sexo', 'tipo_afiliado', 'estado_legado'];
  const lineas = rechazadas.map((r) => [
    r.legadoId, r.motivo, r.detalle, r.datos.cedula, r.datos.name, r.datos.lastname,
    r.datos.day_of_birth, r.datos.gender, r.tipoAfiliado, r.estadoLegado,
  ].map(escapar).join(','));
  fs.writeFileSync(ruta, `\uFEFF${columnas.join(',')}\n${lineas.join('\n')}\n`, 'utf8');
  console.log(`\nCSV de rechazadas: ${ruta} (${rechazadas.length} filas). Contiene datos personales: no lo suba a ningún repositorio.`);
}

async function cargarEstadoDeLaBase(prisma) {
  const [previas, personas, conMatricula] = await Promise.all([
    prisma.padronLegado.findMany({ select: { legadoId: true, estadoImportacion: true } }),
    prisma.persona.findMany({
      where: { numeroDocumento: { not: null } },
      select: { id: true, tipoDocumento: true, numeroDocumento: true, complemento: true },
    }),
    prisma.persona.findMany({ where: { matricula: { not: null } }, select: { matricula: true } }),
  ]);
  return {
    // Lo importado no se toca; lo rechazado se vuelve a evaluar por si ya se corrigió en el origen.
    yaImportados: new Set(previas.filter((f) => f.estadoImportacion === 'IMPORTADO').map((f) => f.legadoId)),
    rechazadasPrevias: new Set(previas.filter((f) => f.estadoImportacion === 'RECHAZADO').map((f) => f.legadoId)),
    documentos: new Map(personas.map((p) => [claveDocumento(p), p.id])),
    matriculas: new Set(conteoMatriculas(conMatricula)),
  };
}
const conteoMatriculas = (filas) => filas.map((f) => f.matricula);

async function aplicar(prisma, plan) {
  const auditoria = require('../src/utils/auditoria-afiliacion');
  const datosPersona = ({ datos, matricula }) => ({
    ...datos,
    fechaNacimiento: new Date(`${datos.fechaNacimiento}T00:00:00.000Z`),
    matricula,
  });
  const datosLegado = ({ legado }) => ({
    estadoImportacion: 'IMPORTADO',
    motivoRechazo: null,
    detalleRechazo: null,
    coincideConPersonaId: null,
    matriculaLegada: legado.matriculaLegada,
    tipoAfiliado: legado.tipoAfiliado,
    estadoLegado: legado.estadoLegado,
    datos: legado.datos,
  });

  const nuevas = plan.importar.filter((r) => !r.eraRechazada);
  const reintentos = plan.importar.filter((r) => r.eraRechazada);

  let hechas = 0;
  for (let i = 0; i < nuevas.length; i += TAMANO_LOTE) {
    const lote = nuevas.slice(i, i + TAMANO_LOTE);
    await prisma.$transaction(lote.map((r) => prisma.persona.create({
      data: { ...datosPersona(r), padronLegado: { create: { legadoId: r.legado.legadoId, ...datosLegado(r) } } },
    })));
    hechas += lote.length;
    process.stdout.write(`\r  personas creadas: ${hechas}/${nuevas.length}`);
  }
  if (nuevas.length) process.stdout.write('\n');

  // Una fila rechazada que ya se corrigió: su registro de rastro existe; se le asigna la persona nueva.
  for (const r of reintentos) {
    await prisma.$transaction(async (tx) => {
      const persona = await tx.persona.create({ data: datosPersona(r) });
      await tx.padronLegado.update({
        where: { legadoId: r.legado.legadoId },
        data: { personaId: persona.id, ...datosLegado(r) },
      });
    });
  }
  if (reintentos.length) console.log(`  rechazadas que ahora entran: ${reintentos.length}`);

  for (let i = 0; i < plan.rechazar.length; i += TAMANO_LOTE) {
    const lote = plan.rechazar.slice(i, i + TAMANO_LOTE);
    await prisma.$transaction(lote.map((r) => {
      const campos = {
        estadoImportacion: 'RECHAZADO',
        motivoRechazo: r.motivo,
        detalleRechazo: r.detalle,
        coincideConPersonaId: r.coincideConPersonaId,
        matriculaLegada: r.matriculaLegada,
        tipoAfiliado: r.tipoAfiliado,
        estadoLegado: r.estadoLegado,
        datos: r.datos,
      };
      return prisma.padronLegado.upsert({
        where: { legadoId: r.legadoId },
        create: { legadoId: r.legadoId, ...campos },
        update: campos,
      });
    }));
  }

  await auditoria.registrar(null, {
    operacion: 'IMPORTACION',
    entidad: 'padron_legado',
    entidadId: 0,
    motivo: `${MOTIVO_AUDITORIA}: ${plan.importar.length} personas, ${plan.rechazar.length} rechazadas`,
  });
}

async function main() {
  const args = leerArgumentos(process.argv.slice(2));
  if (!args.dump) {
    console.error('Falta --dump <ruta al .sql>. Ver la cabecera del script.');
    process.exit(1);
  }
  if (args.sinBd && args.aplicar) {
    console.error('--sin-bd y --aplicar son incompatibles: para escribir hace falta la base.');
    process.exit(1);
  }

  console.log(`Leyendo ${args.dump} …`);
  const filas = await leerDump(args.dump, args.limite);

  let prisma = null;
  let estado = { yaImportados: new Set(), documentos: new Map(), matriculas: new Set() };
  if (!args.sinBd) {
    prisma = require('../src/config/prisma-client');
    estado = await cargarEstadoDeLaBase(prisma);
  }

  const plan = await planificar(filas, estado);
  informe(plan, filas.length);
  if (args.rechazados) escribirCsv(args.rechazados, plan.rechazar);

  if (!args.aplicar) {
    console.log(`\nSimulación${args.sinBd ? ' (sin base: no se detectan duplicados contra lo ya cargado)' : ''}. Use --aplicar para escribir.`);
    return;
  }
  await aplicar(prisma, plan);
  console.log('\nListo.');
}

module.exports = { planificar, leerDump };

if (require.main === module) {
  main()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      if (!process.argv.includes('--sin-bd')) {
        const prisma = require('../src/config/prisma-client');
        await prisma.$disconnect();
      }
    });
}
