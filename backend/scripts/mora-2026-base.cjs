
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { root, conectar, ejecutarPg, escribirEntorno } = require('./mora-2026-db.cjs');

const carpeta = path.join(root, '.local/mora-2026');
const backend = path.join(root, 'backend');
const entorno = path.join(carpeta, 'backend.env');
const patron = /^integra_mora_qa_2026_\d+$/;
const esLocal = url => ['127.0.0.1', 'localhost'].includes(url.hostname) && /^(public|)$/.test(url.searchParams.get('schema') || '');

async function prepararBase() {
  require('dotenv').config({ path: path.join(backend, '.env') });
  const origen = new URL(process.env.DATABASE_URL);
  assert(esLocal(origen), 'El origen debe ser el PostgreSQL local con esquema público.');
  const baseOrigen = origen.pathname.slice(1);
  assert(!patron.test(baseOrigen), 'Use la base local de origen para construir el padrón de ensayo.');
  const modelo = new URL(process.env.QA_MORA_MODELO_URL || origen);
  assert(esLocal(modelo), 'La base modelo debe ser PostgreSQL local con esquema público.');
  const baseModelo = modelo.pathname.slice(1);
  assert(!patron.test(baseModelo), 'Use el esquema de la base integrada como modelo.');
  const integrado = ejecutarPg('psql', ['-X', '-At', '-c',
    "SELECT count(*) FROM public._prisma_migrations WHERE migration_name = '20261128210000_cotizaciones_vistas_y_controles' AND finished_at IS NOT NULL"],
  modelo, baseModelo);
  assert.equal(integrado.trim(), '1', 'Configure QA_MORA_MODELO_URL con la base integrada migrada.');
  fs.mkdirSync(carpeta, { recursive: true });
  const marca = Date.now();
  const respaldo = path.join(carpeta, `respaldo-origen-${marca}.dump`);
  ejecutarPg('pg_dump', ['-Fc', '-f', respaldo], origen, baseOrigen);
  assert(fs.statSync(respaldo).size > 0, 'El respaldo está vacío.');
  const inventario = ejecutarPg('pg_restore', ['--list', respaldo], origen, baseOrigen);
  assert(inventario.includes('TABLE DATA public empresas'), 'El archivo no contiene el padrón respaldado.');

  const origenDb = conectar(origen, baseOrigen);
  let padron, cotizaciones;
  try {
    [padron, cotizaciones] = await Promise.all([
      origenDb.empresa.findMany({ orderBy: { id: 'asc' }, select: { id: true, tipoEmpleador: true } }),
      origenDb.cotizacionUfv.findMany({
        where: { fecha: { gte: new Date('2026-01-01'), lt: new Date('2027-01-01') }, fuente: { startsWith: 'BCB_VERIFICADO:https://www.bcb.gob.bo/librerias/indicadores/ufv/' } },
        select: { fecha: true, valor: true, fuente: true },
      }),
    ]);
  } finally { await origenDb.$disconnect(); }

  const nombre = 'integra_mora_qa_2026_' + marca;
  assert(patron.test(nombre) && nombre !== baseOrigen && nombre !== baseModelo);
  const esquema = path.join(carpeta, `esquema-integrado-${marca}.dump`);
  const historialMigracion = path.join(carpeta, `migraciones-integradas-${marca}.dump`);
  ejecutarPg('pg_dump', ['-Fc', '--schema-only', '-f', esquema], modelo, baseModelo);
  ejecutarPg('pg_dump', ['-Fc', '--data-only', '--table=public._prisma_migrations', '-f', historialMigracion], modelo, baseModelo);
  ejecutarPg('psql', ['-X', '-v', 'ON_ERROR_STOP=1', '-c', 'CREATE DATABASE ' + nombre], origen, baseOrigen);
  const destino = new URL(origen);
  destino.pathname = '/' + nombre;
  destino.search = '?schema=public';
  for (const archivo of [esquema, historialMigracion]) {
    ejecutarPg('pg_restore', ['--no-owner', '--no-privileges', '--single-transaction', archivo], destino, nombre);
  }
  const valores = {
    DATABASE_URL: destino.toString(), JWT_SECRET: randomBytes(48).toString('hex'), RECIBO_SELLADO_CLAVE: randomBytes(48).toString('hex'),
    NOTIFICACIONES_MORA_AUTO: 'false', SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '',
    WHATSAPP_CLOUD_TOKEN: '', WHATSAPP_PHONE_NUMBER_ID: '',
    QA_MORA_DB: nombre, QA_MORA_CLAVE: randomBytes(12).toString('hex'), PORT: '4226',
    CORS_ORIGIN: 'http://127.0.0.1:4226',
  };
  const migracion = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], {
    cwd: backend, env: { ...process.env, ...valores }, stdio: 'inherit', windowsHide: true,
  });
  assert.equal(migracion.status, 0, 'No se completaron las migraciones de la base de pruebas.');
  const destinoDb = conectar(destino, nombre);
  try {
    await destinoDb.cotizacionUfv.createMany({ data: cotizaciones });
  } finally { await destinoDb.$disconnect(); }
  fs.writeFileSync(path.join(carpeta, 'padron-origen.json'), JSON.stringify(padron));
  escribirEntorno(entorno, valores);
  return { respaldo, nombre, empresasOrigen: padron.length, ufvOficial: cotizaciones.length };
}

function cargarEntorno() {
  require('dotenv').config({ path: entorno, override: true });
  const destino = new URL(process.env.DATABASE_URL);
  assert(esLocal(destino) && patron.test(destino.pathname.slice(1)) && '/' + process.env.QA_MORA_DB === destino.pathname,
    'La operación requiere la base aislada creada para Mora 2026.');
  assert.equal(process.env.NOTIFICACIONES_MORA_AUTO, 'false');
  return destino;
}

module.exports = { carpeta, prepararBase, cargarEntorno };
