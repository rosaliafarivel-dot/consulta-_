/** Sólo lectura: no crea bases, no restaura y no ejecuta la preparación. */
const path = require('path');
const { spawnSync } = require('child_process');
const { PrismaClient } = require('@prisma/client');
const { describirError } = require('./crear-copia-revision-sedes');

async function inventario(p) {
  return p.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout='15s'");
    const tablas = await tx.$queryRawUnsafe("SELECT tablename::text AS nombre FROM pg_tables WHERE schemaname='public'");
    const presentes = new Set(tablas.map(t => t.nombre));
    const columnas = await tx.$queryRawUnsafe(`SELECT table_name::text AS tabla,column_name::text AS columna
      FROM information_schema.columns WHERE table_schema='public' AND
      column_name IN ('per_establecimiento_id','sede_establecimiento_id','pld_establecimiento_id')`);
    const r = { tablasPublicas: tablas.length, columnasDeSede: columnas.length, filas: {} };
    for (const tabla of ['personas','afiliaciones','establecimientos','consultorios']) {
      if (!presentes.has(tabla)) { r.filas[tabla] = null; continue; }
      const [c] = await tx.$queryRawUnsafe(`SELECT count(*)::text AS cantidad FROM public."${tabla}"`);
      r.filas[tabla] = c.cantidad;
    }
    if (presentes.has('_prisma_migrations')) {
      const [m] = await tx.$queryRawUnsafe('SELECT count(*)::int AS cantidad FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL');
      r.migracionesTerminadas = m.cantidad;
    }
    return r;
  }, { timeout: 60000 });
}

async function main() {
  require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
  const base = process.argv[2];
  if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(base || '')) throw new Error('Indicar el nombre de la copia con prefijo integra_revision_sedes_.');
  const url = new URL(process.env.DATABASE_URL);
  const origen = new PrismaClient();
  const resultado = { soloLectura: true, copia: base, herramientas: {} };
  const bin = process.argv[3] || '/usr/bin';
  for (const nombre of ['psql','pg_dump','pg_restore']) {
    const r = spawnSync(path.join(bin, nombre + (process.platform === 'win32' ? '.exe' : '')), ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 10000 });
    resultado.herramientas[nombre] = r.status === 0 ? r.stdout.trim().split(/\r?\n/)[0] : 'no_disponible';
  }
  let existe;
  try {
    await origen.$transaction(async tx => {
      await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      const [rol] = await tx.$queryRawUnsafe('SELECT rolcreatedb,rolsuper FROM pg_roles WHERE rolname=current_user');
      resultado.puedeCrearBases = Boolean(rol?.rolcreatedb || rol?.rolsuper);
      const [db] = await tx.$queryRaw`SELECT EXISTS(SELECT 1 FROM pg_database WHERE datname=${base}) AS existe`;
      existe = resultado.copiaExiste = db.existe;
    });
    resultado.origen = await inventario(origen);
  } finally { await origen.$disconnect(); }
  if (existe) {
    url.pathname = '/' + base;
    const copia = new PrismaClient({ datasources: { db: { url: url.toString() } } });
    try { resultado.destino = await inventario(copia); }
    catch (e) { resultado.errorCopia = describirError(e); }
    finally { await copia.$disconnect(); }
  }
  console.log(JSON.stringify(resultado, null, 2));
}
if (require.main === module) main().catch(e => { console.error(describirError(e)); process.exitCode = 1; });
module.exports = { inventario };
