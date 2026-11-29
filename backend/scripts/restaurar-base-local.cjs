/**
 * Restaura el respaldo completo compartido (backend/prisma/backup_integra.sql)
 * en la base PostgreSQL local definida en backend/.env (por defecto: integra),
 * sin requerir permisos CREATEDB si la base ya existe, verifica su integridad SHA-256
 * y sincroniza Prisma Client + migrate deploy.
 *
 * Uso:
 *   cd backend
 *   npm run db:restaurar
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');

const backendDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(backendDir, '..');
const envPath = path.join(backendDir, '.env');
const envExamplePath = path.join(backendDir, '.env.example');

if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
  fs.copyFileSync(envExamplePath, envPath);
  console.log('Se creó backend/.env a partir de backend/.env.example.');
}

require('dotenv').config({ path: envPath });

const dbUrl = process.env.DATABASE_URL;
assert(dbUrl, 'Falta DATABASE_URL en backend/.env');
const parsed = new URL(dbUrl);
assert(
  ['localhost', '127.0.0.1'].includes(parsed.hostname),
  `Por seguridad, db:restaurar solo opera sobre PostgreSQL local (actual: ${parsed.hostname}).`
);

const dbName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
assert(/^[A-Za-z0-9_]+$/.test(dbName), `Nombre de base inválido: ${dbName}`);

// Garantizar clave de sellado demo en backend/.env para verificar recibos AF-06 compartidos
const configDemo = require('../demo/configuracion-demo.json');
if (!process.env.RECIBO_SELLADO_CLAVE) {
  const envActual = fs.readFileSync(envPath, 'utf8');
  if (!/^RECIBO_SELLADO_CLAVE=/m.test(envActual)) {
    fs.appendFileSync(
      envPath,
      `\nRECIBO_SELLADO_CLAVE="${configDemo.claveSelladoRecibos}"\n`,
      'utf8'
    );
  }
}

const manifiesto = require('../demo/base-compartida.manifest.json');
const sqlPath = path.join(repoRoot, manifiesto.archivo);
assert(fs.existsSync(sqlPath), `No se encontró el archivo SQL en ${sqlPath}`);

const sqlBytes = fs.readFileSync(sqlPath);
const shaActual = crypto.createHash('sha256').update(sqlBytes).digest('hex');
assert.equal(shaActual, manifiesto.sha256, 'El SHA-256 de backup_integra.sql no coincide con base-compartida.manifest.json.');

function resolverBinarioPg(bin) {
  const candidatos = [bin];
  if (process.platform === 'win32') {
    for (const ver of ['18', '17', '16', '15', '14']) {
      candidatos.push(`C:\\Program Files\\PostgreSQL\\${ver}\\bin\\${bin}.exe`);
    }
  }
  for (const c of candidatos) {
    const r = spawnSync(c, ['--version'], { encoding: 'utf8', windowsHide: true });
    if (r.status === 0) return c;
  }
  throw new Error(`No se encontró ${bin} en PATH ni en C:\\Program Files\\PostgreSQL\\*\\bin.`);
}

async function asegurarBaseExiste() {
  const targetUrl = new URL(dbUrl);
  targetUrl.search = '';
  const probe = new PrismaClient({ datasources: { db: { url: targetUrl.toString() } } });
  try {
    await probe.$queryRaw`SELECT 1`;
    return;
  } catch (_) {
    // Si la base aún no existe, intenta crearla conectando a /postgres
  } finally {
    await probe.$disconnect();
  }

  const adminUrl = new URL(dbUrl);
  adminUrl.pathname = '/postgres';
  adminUrl.search = '';
  const adminPrisma = new PrismaClient({ datasources: { db: { url: adminUrl.toString() } } });
  try {
    console.log(`Creando base de datos local "${dbName}"...`);
    await adminPrisma.$executeRawUnsafe(`CREATE DATABASE "${dbName}"`);
  } finally {
    await adminPrisma.$disconnect();
  }
}

async function main() {
  await asegurarBaseExiste();

  const targetUrl = new URL(dbUrl);
  targetUrl.search = '';
  const targetPrisma = new PrismaClient({ datasources: { db: { url: targetUrl.toString() } } });
  try {
    console.log(`Reiniciando esquema public en "${dbName}"...`);
    await targetPrisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS public CASCADE;');
    await targetPrisma.$executeRawUnsafe('CREATE SCHEMA public;');
  } finally {
    await targetPrisma.$disconnect();
  }

  const psqlBin = resolverBinarioPg('psql');
  console.log(`Restaurando ${manifiesto.archivo} en "${dbName}"...`);
  let sqlFileParaPsql = sqlPath;
  let tmpSqlDescomprimido = null;
  if (sqlPath.endsWith('.gz')) {
    tmpSqlDescomprimido = path.join(os.tmpdir(), `integra_restore_${Date.now()}.sql`);
    fs.writeFileSync(tmpSqlDescomprimido, zlib.gunzipSync(sqlBytes));
    sqlFileParaPsql = tmpSqlDescomprimido;
  }
  const envPg = {
    ...process.env,
    PGPASSWORD: decodeURIComponent(parsed.password || ''),
  };
  const args = [
    '-h', parsed.hostname,
    '-p', parsed.port || '5432',
    '-U', decodeURIComponent(parsed.username || 'postgres'),
    '-d', dbName,
    '-v', 'ON_ERROR_STOP=1',
    '--single-transaction',
    '-q',
    '-f', sqlFileParaPsql,
  ];
  let res;
  try {
    res = spawnSync(psqlBin, args, { env: envPg, encoding: 'utf8', windowsHide: true });
  } finally {
    if (tmpSqlDescomprimido && fs.existsSync(tmpSqlDescomprimido)) {
      fs.unlinkSync(tmpSqlDescomprimido);
    }
  }
  if (res.status !== 0) {
    throw new Error(`Error al ejecutar psql:\n${res.stderr || res.stdout}`);
  }

  console.log('Verificando migraciones Prisma (prisma migrate deploy)...');
  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const mig = spawnSync(npxCmd, ['prisma', 'migrate', 'deploy'], {
    cwd: backendDir,
    env: process.env,
    encoding: 'utf8',
    windowsHide: true,
    shell: process.platform === 'win32',
  });
  if (mig.status !== 0) {
    throw new Error(`Error en prisma migrate deploy:\n${mig.stderr || mig.stdout}`);
  }
  process.stdout.write(mig.stdout);

  console.log(`\nBase "${dbName}" restaurada y sincronizada exitosamente.`);
  console.log('Credenciales demo disponibles en: backend/demo/accesos-demo.json');
}

main().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});
