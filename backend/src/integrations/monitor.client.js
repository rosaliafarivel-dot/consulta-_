const env = require('../config/env');

/**
 * Cliente del servicio MONITOR de la ASUSS.
 *
 * MONITOR recibe TOTALES de población (titulares y beneficiarios válidos y
 * observados, recién nacidos) por departamento y regional. Los expedientes
 * individuales de cada asegurado NO van por acá: eso corresponde a BDPA.
 *
 * Endpoints documentados: POST /api/v1/login, POST /api/v1/save,
 * GET /api/v1/findDeclaracion.
 */

let tokenCache = null;

async function login() {
  if (tokenCache && tokenCache.expira > Date.now()) return tokenCache.token;

  const respuesta = await fetch(`${env.monitor.baseUrl}/api/v1/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario: env.monitor.usuario, contrasena: env.monitor.contrasena }),
  });
  if (!respuesta.ok) {
    throw new Error(`MONITOR login falló con ${respuesta.status}`);
  }
  const { token } = await respuesta.json();
  tokenCache = { token, expira: Date.now() + 30 * 60 * 1000 };
  return token;
}

async function save(declaracion) {
  if (!env.monitor.habilitado) {
    // Sin credenciales el envío se simula para poder ejercitar el flujo completo.
    return { simulado: true, enviado: declaracion, fecha: new Date().toISOString() };
  }
  const token = await login();
  const respuesta = await fetch(`${env.monitor.baseUrl}/api/v1/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(declaracion),
  });
  if (!respuesta.ok) {
    throw new Error(`MONITOR save falló con ${respuesta.status}`);
  }
  return respuesta.json();
}

async function findDeclaracion() {
  if (!env.monitor.habilitado) return { simulado: true, ultima: null };
  const token = await login();
  const respuesta = await fetch(`${env.monitor.baseUrl}/api/v1/findDeclaracion`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!respuesta.ok) {
    throw new Error(`MONITOR findDeclaracion falló con ${respuesta.status}`);
  }
  return respuesta.json();
}

module.exports = { save, findDeclaracion };
