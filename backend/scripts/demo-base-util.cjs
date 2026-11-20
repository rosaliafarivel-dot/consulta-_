const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const validarNombre = nombre => { assert(/^[a-z][a-z0-9_]{0,62}$/.test(nombre), 'Nombre de base inválido.'); return nombre; };
function conectar(url, base) {
  const copia = new URL(url); copia.pathname = '/' + validarNombre(base); copia.search = '?schema=public';
  return new PrismaClient({ datasources: { db: { url: copia.toString() } } });
}
function ejecutarPg(comando, args, url, base) {
  const u = new URL(url);
  assert(['127.0.0.1','localhost'].includes(u.hostname), 'La copia de demostración solo admite PostgreSQL local.');
  const bin = process.env.PG_BIN || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '');
  const exe = bin ? path.join(bin, comando + (process.platform === 'win32' ? '.exe' : '')) : comando;
  const r = spawnSync(exe, ['-h',u.hostname,'-p',u.port||'5432','-U',decodeURIComponent(u.username),'-d',validarNombre(base),...args],
    { env: { ...process.env, PGPASSWORD:decodeURIComponent(u.password), PGCONNECT_TIMEOUT:'10' }, windowsHide:true, encoding:'utf8', maxBuffer:8*1024*1024 });
  if (r.status !== 0) throw Error(`${comando}: ${r.error?.message || r.stderr || 'falló el comando'}`);
  return r.stdout;
}
async function contarTablas(p) {
  const tablas = await p.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`;
  const resultado = {};
  for (const {tablename} of tablas) {
    assert(/^[a-z_][a-z0-9_]*$/.test(tablename));
    const [r] = await p.$queryRawUnsafe(`SELECT count(*)::int AS cantidad FROM public."${tablename}"`);
    resultado[tablename] = r.cantidad;
  }
  return resultado;
}
function entornoDemo(url, base) {
  const u = new URL(url); u.pathname='/'+validarNombre(base);u.search='?schema=public';
  return { DATABASE_URL:u.toString(), JWT_SECRET:require('node:crypto').randomBytes(48).toString('hex'),
    RECIBO_SELLADO_CLAVE:require('../demo/configuracion-demo.json').claveSelladoRecibos, PORT:'3011', JWT_EXPIRES_IN:'8h', CORS_ORIGIN:'http://localhost:4211' };
}
function escribirEntorno(archivo, valores) {
  fs.mkdirSync(path.dirname(archivo),{recursive:true});
  fs.writeFileSync(archivo,Object.entries(valores).map(([k,v])=>`${k}=${JSON.stringify(v)}`).join('\n')+'\n',{mode:0o600});
}
module.exports = { root, validarNombre, conectar, ejecutarPg, contarTablas, entornoDemo, escribirEntorno };
