/**
 * Copia completa para revisar cambios de catálogo en una base independiente.
 * Uso desde backend: node scripts/crear-copia-revision-sedes.js <base_nueva> <directorio_bin_postgresql>
 * No restaura sobre una base existente. DATABASE_URL identifica la base origen.
 */
const path = require('path');
const { spawn } = require('child_process');
const { PrismaClient } = require('@prisma/client');

async function crearCopia(nombre, bin) {
  if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(nombre)) {
    throw new Error('El destino debe tener el prefijo integra_revision_sedes_ y contener solo letras minúsculas, números y guiones bajos.');
  }
  const conexion = new URL(process.env.DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(conexion.protocol)) throw new Error('Se requiere PostgreSQL.');
  if (decodeURIComponent(conexion.pathname.slice(1)) === nombre) throw new Error('El destino coincide con el origen.');
  const entorno = {
    ...process.env,
    PGHOST: conexion.hostname,
    PGPORT: conexion.port || '5432',
    PGUSER: decodeURIComponent(conexion.username),
    PGPASSWORD: decodeURIComponent(conexion.password),
    PGDATABASE: decodeURIComponent(conexion.pathname.slice(1)),
  };
  const sslmode = conexion.searchParams.get('sslmode');
  if (sslmode) entorno.PGSSLMODE = sslmode;
  const prisma = new PrismaClient();
  try {
    const existentes = await prisma.$queryRaw`SELECT datname::text AS nombre FROM pg_database WHERE datname = ${nombre}`;
    if (existentes.length) throw new Error('La base destino ya existe. Elige un nombre nuevo.');
    await prisma.$executeRawUnsafe(`CREATE DATABASE "${nombre}"`);
  } finally {
    await prisma.$disconnect();
  }
  const extension = process.platform === 'win32' ? '.exe' : '';
  const dump = spawn(path.join(bin, 'pg_dump' + extension), ['--format=custom', '--no-owner', '--no-privileges'], {
    env: entorno, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const restore = spawn(path.join(bin, 'pg_restore' + extension), [
    '--exit-on-error', '--no-owner', '--no-privileges', '--dbname', nombre,
  ], { env: entorno, windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  dump.stdout.pipe(restore.stdin);
  // Las herramientas no reciben contraseñas en los argumentos.
  dump.stderr.resume();
  restore.stderr.resume();
  restore.stdin.on('error', () => {});
  const terminado = (proceso, otro) => new Promise((resolve, reject) => {
    proceso.once('error', () => {
      otro.kill();
      reject(new Error('No se pudo iniciar una herramienta PostgreSQL. Revisa el directorio bin.'));
    });
    proceso.once('close', codigo => {
      if (codigo !== 0) {
        otro.kill();
        reject(new Error('La copia no terminó correctamente. El destino quedó incompleto y debe revisarse antes de usarlo.'));
      } else resolve();
    });
  });
  await Promise.all([terminado(dump, restore), terminado(restore, dump)]);
  return { baseOrigen: entorno.PGDATABASE, baseCopia: nombre, estado: 'copia_completada' };
}

async function main() {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  try {
    const [nombre, bin] = process.argv.slice(2);
    if (!nombre || !bin) throw new Error('Indica el nombre de la copia y el directorio bin de PostgreSQL.');
    process.stdout.write(JSON.stringify(await crearCopia(nombre, bin), null, 2) + '\n');
  } catch (error) {
    process.stderr.write(describirError(error) + '\n');
    process.exitCode = 1;
  }
}
if (require.main === module) main();
function describirError(error) {
  if (!error.code) return error.message;
  const sqlstate = /^[A-Z0-9]{5}$/.test(error.meta?.code || '') ? error.meta.code : null;
  const causas = {
    '42501': 'El usuario de PostgreSQL no tiene permisos para esta operación. No se restauró ninguna copia.',
    '42P04': 'La base destino ya existe. No restaurar encima; comprobarla primero.',
    '25001': 'PostgreSQL rechazó CREATE DATABASE dentro de una transacción.',
    '0A000': 'PostgreSQL o Prisma rechazó una operación o tipo no compatible.',
  };
  return 'Error PostgreSQL ' + error.code + (sqlstate ? ' / SQLSTATE ' + sqlstate : '') +
    (causas[sqlstate] ? ': ' + causas[sqlstate] : '. No se muestran credenciales ni filas de datos.');
}
module.exports = { crearCopia, describirError };
