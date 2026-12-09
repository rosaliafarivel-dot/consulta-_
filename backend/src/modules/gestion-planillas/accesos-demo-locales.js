const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcrypt');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const accesoPortal = require('./acceso-portal');
const { portal: compartidas } = require('../../../demo/accesos-demo.json');
const { leerAccesos } = require('../../../scripts/portal-qa-accesos.cjs');

const RUTA_ACCESOS_PRUEBA = path.resolve(__dirname, '../../../../.local/portal-pruebas-accesos.json');

function leerAccesosPruebaLocales() {
  try {
    if (!fs.existsSync(RUTA_ACCESOS_PRUEBA)) return [];
    const datos = JSON.parse(fs.readFileSync(RUTA_ACCESOS_PRUEBA, 'utf8'));
    if (!Array.isArray(datos)) return [];
    return datos.filter(c =>
      typeof c?.numeroPatronal === 'string' && c.numeroPatronal
      && typeof c?.nit === 'string' && c.nit
      && typeof c?.contrasena === 'string' && c.contrasena.length >= 8 && Buffer.byteLength(c.contrasena) <= 72);
  } catch {
    return [];
  }
}

function cuentasDemo() {
  const cuentas = [...compartidas];
  try {
    const qa = leerAccesos();
    for (const [numeroPatronal, contrasena] of Object.entries(qa)) {
      cuentas.push({ numeroPatronal, contrasena, nit: '990000' + numeroPatronal.slice(-4) });
    }
  } catch {
    // Las cuentas QA privadas se añaden solo cuando el entorno local las ha preparado.
  }
  for (const prueba of leerAccesosPruebaLocales()) {
    if (!cuentas.some(c => c.numeroPatronal === prueba.numeroPatronal)) cuentas.push(prueba);
  }
  return cuentas;
}

const hostsLocales = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '::ffff:127.0.0.1']);
const noDisponible = () => new ApiError(404, 'demo_no_disponible', 'El acceso rápido no está disponible para esta cuenta.');

function urlLocal(valor) {
  try { return hostsLocales.has(new URL(valor).hostname); }
  catch { return false; }
}

function soloDemoLocal(req, res, next) {
  const reenviados = ['x-forwarded-for', 'x-forwarded-host'].flatMap(h => String(req.get(h) || '').split(',').map(v => v.trim()).filter(Boolean));
  const origen = req.get('origin');
  if (process.env.NODE_ENV === 'production' || process.env.PORTAL_ACCESOS_DEMO !== '1'
    || !urlLocal(process.env.DATABASE_URL) || !urlLocal('http://' + req.get('host'))
    || !hostsLocales.has(req.socket.remoteAddress) || req.get('forwarded')
    || reenviados.some(v => !hostsLocales.has(v) && !urlLocal('http://' + v))
    || (origen && !urlLocal(origen)) || req.get('sec-fetch-site') === 'cross-site') return next(noDisponible());
  res.set('Cache-Control', 'private, no-store');
  next();
}

function coincide(cuenta, acceso) {
  return acceso?.activo && acceso.empresa?.nit === cuenta.nit
    && ['activo', 'alta'].includes(String(acceso.empresa.estado).trim().toLowerCase());
}

async function listar() {
  const cuentas = cuentasDemo();
  const accesos = await prisma.accesoPortal.findMany({
    where: { numeroPatronal: { in: cuentas.map(c => c.numeroPatronal) }, activo: true },
    select: { activo: true, numeroPatronal: true, passwordHash: true, empresa: { select: { nit: true, estado: true, razonSocial: true } } },
  });
  const porPatronal = new Map(accesos.map(a => [a.numeroPatronal, a]));
  const disponibles = await Promise.all(cuentas.map(async cuenta => {
    const acceso = porPatronal.get(cuenta.numeroPatronal);
    if (!coincide(cuenta, acceso) || !await bcrypt.compare(cuenta.contrasena, acceso.passwordHash)) return null;
    return { patronal: cuenta.numeroPatronal, empresa: acceso.empresa.razonSocial, nit: cuenta.nit };
  }));
  return disponibles.filter(Boolean);
}

async function iniciar(patronal) {
  const cuenta = cuentasDemo().find(c => c.numeroPatronal === patronal);
  if (!cuenta) throw noDisponible();
  const acceso = await prisma.accesoPortal.findFirst({
    where: { numeroPatronal: patronal }, select: { activo: true, empresa: { select: { nit: true, estado: true } } },
  });
  if (!coincide(cuenta, acceso)) throw noDisponible();
  return accesoPortal.autenticar({ numeroPatronal: patronal, contrasena: cuenta.contrasena });
}

module.exports = { soloDemoLocal, listar, iniciar };
