/** Diagnóstico previo a sincronización. No instala triggers ni modifica la base. */
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const { PrismaClient, Prisma } = require('@prisma/client');
const globales = require('../config/catalogos-globales-sede.json').modelos;
const VERSION = 1;
const REVISION_SCRIPT = 2;
const q = nombre => '"' + nombre.replace(/"/g, '""') + '"';
const hash = valor => crypto.createHash('sha256').update(JSON.stringify(valor)).digest('hex');

function describirModelo(m) {
  const escalares = m.fields.filter(f => f.kind !== 'object');
  const nombresPk = m.primaryKey?.fields || escalares.filter(f => f.isId).map(f => f.name);
  const columnaSede = escalares.find(f => f.name === (['Persona', 'PadronLegado'].includes(m.name) ? 'establecimientoId' : 'sedeId'));
  return {
    modelo: m.name, tabla: m.dbName || m.name,
    compartidoEnAplicacion: Boolean(globales[m.name]),
    columnaSede: columnaSede?.dbName || columnaSede?.name || null,
    pk: nombresPk.map(nombre => escalares.find(f => f.name === nombre)).map(f => f.dbName || f.name),
    columnas: escalares.map(f => f.dbName || f.name),
  };
}

async function revisar(prisma, etiqueta) {
  return prisma.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '30s'");
    const [servidor] = await tx.$queryRawUnsafe(`SELECT current_database() AS base,
      current_setting('server_version') AS postgres,
      current_setting('transaction_read_only') AS solo_lectura`);
    const columnas = await tx.$queryRawUnsafe(`SELECT table_name, column_name, data_type,
      udt_name, is_nullable, column_default FROM information_schema.columns
      WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`);
    const restricciones = await tx.$queryRawUnsafe(`SELECT c.relname AS tabla, con.conname AS nombre,
      pg_get_constraintdef(con.oid) AS definicion FROM pg_constraint con
      JOIN pg_class c ON c.oid = con.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' ORDER BY c.relname, con.conname`);
    const indices = await tx.$queryRawUnsafe(`SELECT tablename, indexname, indexdef FROM pg_indexes
      WHERE schemaname = 'public' ORDER BY tablename, indexname`);
    const tablas = new Map();
    for (const c of columnas) {
      if (!tablas.has(c.table_name)) tablas.set(c.table_name, new Set());
      tablas.get(c.table_name).add(c.column_name);
    }
    const modelos = [];
    for (const m of Prisma.dmmf.datamodel.models) {
      const d = describirModelo(m);
      const presentes = tablas.get(d.tabla);
      if (!presentes || d.columnas.some(c => !presentes.has(c))) {
        modelos.push({ ...d, estado: 'esquema_incompleto' });
        continue;
      }
      const tabla = 'public.' + q(d.tabla);
      const [conteo] = await tx.$queryRawUnsafe(`SELECT count(*)::text AS total FROM ${tabla}`);
      let sedes = [];
      if (d.columnaSede) {
        sedes = await tx.$queryRawUnsafe(`SELECT ${q(d.columnaSede)} AS sede,
          count(*)::text AS total FROM ${tabla} GROUP BY ${q(d.columnaSede)} ORDER BY ${q(d.columnaSede)} NULLS LAST`);
      }
      // No se exportan personas, credenciales ni contenido de documentos. Estas
      // huellas sólo permiten advertir que una misma PK tiene contenido distinto.
      // MD5 aquí no autentica datos ni protege contraseñas.
      let huellas = [];
      if (!d.compartidoEnAplicacion && d.pk.length) {
        const sinSede = d.columnaSede ? `to_jsonb(t) - '${d.columnaSede.replace(/'/g, "''")}'` : 'to_jsonb(t)';
        huellas = await tx.$queryRawUnsafe(`SELECT md5(jsonb_build_array(${d.pk.map(c => 't.' + q(c)).join(',')})::text) AS clave,
          md5(to_jsonb(t)::text) AS contenido,
          md5((${sinSede})::text) AS "contenidoSinSede" FROM ${tabla} t ORDER BY clave`);
      }
      modelos.push({ ...d, estado: 'revisado', total: conteo.total, sedes, huellas });
    }
    const migraciones = tablas.has('_prisma_migrations')
      ? await tx.$queryRawUnsafe('SELECT migration_name, checksum FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name') : [];
    const sedes = await tx.establecimiento.findMany({ select: { id: true, nombre: true, departamento: true, estado: true }, orderBy: { id: 'asc' } });
    const desconocidas = [...tablas.keys()].filter(t => t !== '_prisma_migrations' && !modelos.some(m => m.tabla === t));
    return {
      formato: VERSION, revisionScript: REVISION_SCRIPT, etiqueta,
      generadoEn: new Date().toISOString(), equipoEjecutor: require('os').hostname(), servidor,
      autorizaSincronizacion: false,
      advertencia: 'Diagnóstico solamente. Diferencias de huellas pueden ser cambios legítimos o IDs reutilizados. No fusiona ni decide ganadores.',
      esquema: { columnas, restricciones, indices, huella: hash({ columnas, restricciones, indices }) },
      migraciones, sedes, modelos, tablasNoModeladas: desconocidas,
      adjuntos: 'Los archivos de uploads y otros sistemas externos requieren un intercambio separado. No se leyeron sus archivos.',
    };
  }, { isolationLevel: 'RepeatableRead', timeout: 300000 });
}

function comparar(a, b) {
  if (a.formato !== VERSION || b.formato !== VERSION || !Array.isArray(a.modelos) || !Array.isArray(b.modelos)) {
    throw new Error('Formato de diagnóstico no compatible');
  }
  const tablas = a.modelos.map(m => {
    const otro = b.modelos.find(n => n.modelo === m.modelo);
    const claves = new Map((otro?.huellas || []).map(h => [h.clave, h.contenido]));
    const huellasOtras = new Map((otro?.huellas || []).map(h => [h.clave, h]));
    const propias = new Set((m.huellas || []).map(h => h.clave));
    let iguales = 0, diferentes = 0, soloA = 0, diferenciaSoloSede = 0, paresSinSede = 0;
    for (const h of m.huellas || []) {
      if (!claves.has(h.clave)) soloA++;
      else if (claves.get(h.clave) === h.contenido) iguales++;
      else diferentes++;
      const otra = huellasOtras.get(h.clave);
      if (h.contenidoSinSede && otra?.contenidoSinSede) {
        paresSinSede++;
        if (h.contenido !== otra.contenido && h.contenidoSinSede === otra.contenidoSinSede) diferenciaSoloSede++;
      }
    }
    const soloB = [...claves.keys()].filter(k => !propias.has(k)).length;
    return { modelo: m.modelo, totalA: m.total, totalB: otro?.total,
      mismoIdMismoContenido: iguales, mismoIdContenidoDiferente: diferentes,
      clavesSoloA: soloA, clavesSoloB: soloB,
      paresConHuellaSinSede: paresSinSede, mismoIdDifiereSoloSede: paresSinSede ? diferenciaSoloSede : null,
      requiereRevision: !otro || m.estado !== 'revisado' || otro.estado !== 'revisado' || diferentes > 0 || soloA > 0 || soloB > 0 };
  });
  const sedes = a.sedes.map(s => {
    const misma = b.sedes.find(t => t.nombre === s.nombre && t.departamento === s.departamento);
    const mismoId = b.sedes.find(t => t.id === s.id);
    return { nombre: s.nombre, idA: s.id, idB: misma?.id ?? null,
      distintoId: Boolean(misma && misma.id !== s.id),
      idReutilizado: Boolean(mismoId && (mismoId.nombre !== s.nombre || mismoId.departamento !== s.departamento)) };
  });
  return { formato: VERSION, etiquetas: [a.etiqueta, b.etiqueta], autorizaSincronizacion: false,
    mismoEsquema: a.esquema.huella === b.esquema.huella,
    mismasMigraciones: hash(a.migraciones) === hash(b.migraciones), sedes, tablas,
    siguientePaso: 'Reconciliar identidades y catálogos; definir rutas, permisos, conflictos y adjuntos; probar en copias antes de habilitar intercambio.' };
}

async function main(args = process.argv.slice(2)) {
  if (args.length === 1 && args[0] === '--version') {
    console.log('Diagnóstico de sincronización: revisión ' + REVISION_SCRIPT + ' (con huella sin sede).');
    return;
  }
  if (args.includes('--help') || !args.length) {
    console.log('node scripts/revisar-sincronizacion.js <etiqueta> [archivo_nuevo.json]\nnode scripts/revisar-sincronizacion.js --comparar principal.json hospital.json [archivo_nuevo.json]\nUsa DATABASE_URL local; sólo lectura. No incluye credenciales ni filas de negocio en claro.');
    return;
  }
  let resultado, salida;
  if (args[0] === '--comparar') {
    if (!args[1] || !args[2]) throw new Error('Faltan los dos diagnósticos');
    resultado = comparar(JSON.parse(await fs.readFile(args[1], 'utf8')), JSON.parse(await fs.readFile(args[2], 'utf8')));
    salida = args[3];
  } else {
    if (!/^[a-z0-9_-]{1,60}$/i.test(args[0])) throw new Error('Etiqueta inválida');
    require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
    const prisma = new PrismaClient();
    try { resultado = await revisar(prisma, args[0]); } finally { await prisma.$disconnect(); }
    salida = args[1];
  }
  const texto = JSON.stringify(resultado, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2) + '\n';
  if (salida) {
    // No reemplazar accidentalmente una configuración, informe o archivo existente.
    await fs.writeFile(salida, texto, { flag: 'wx', mode: 0o600 });
    console.log('Diagnóstico guardado. Sólo lectura; no se habilitó sincronización.');
  } else process.stdout.write(texto);
}

if (require.main === module) main().catch(() => {
  console.error('No se completó la revisión. Compruebe conexión, permisos, esquema y que el archivo de salida sea nuevo. No se muestran datos de conexión.');
  process.exitCode = 1;
});
module.exports = { revisar, comparar, describirModelo };
