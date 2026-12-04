const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');

const rutaAccesos = path.resolve(__dirname, '../../.local/portal-qa-accesos.json');
const patronales = ['900-01-9801', '900-01-9802', '900-01-9803'];

function comprobarBaseQa(url) {
  const destino = new URL(url);
  if (process.env.NODE_ENV === 'production'
    || !['127.0.0.1', 'localhost', '[::1]'].includes(destino.hostname)
    || !/^\/integra_portal_qa_[a-z0-9_]+$/.test(destino.pathname)) {
    throw new Error('Use una base local de pruebas integra_portal_qa_*.');
  }
}

function leerAccesos(generar = false) {
  if (generar && !fs.existsSync(rutaAccesos)) {
    fs.mkdirSync(path.dirname(rutaAccesos), { recursive: true });
    const accesos = Object.fromEntries(patronales.map(patronal => [patronal, randomBytes(24).toString('base64url')]));
    fs.writeFileSync(rutaAccesos, JSON.stringify(accesos, null, 2), { flag: 'wx', mode: 0o600 });
  }
  if (!fs.existsSync(rutaAccesos)) throw new Error('Ejecute primero el seed Portal QA para generar las credenciales locales.');
  const accesos = JSON.parse(fs.readFileSync(rutaAccesos, 'utf8'));
  if (!patronales.every(p => typeof accesos[p] === 'string' && accesos[p].length >= 8 && Buffer.byteLength(accesos[p]) <= 72)) {
    throw new Error('La configuración local de accesos Portal QA está incompleta.');
  }
  return Object.fromEntries(patronales.map(p => [p, accesos[p]]));
}

module.exports = { comprobarBaseQa, leerAccesos };
