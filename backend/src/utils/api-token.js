const crypto = require('crypto');

const SCOPES = {
  'afiliacion:lectura': 'Consulta de asegurados y derecho vigente',
  'empresas:lectura': 'Consulta de empresas empleadoras',
  'agenda:lectura': 'Disponibilidad y planificaciones médicas',
  'reservas:lectura': 'Consulta de reservas con los datos necesarios para su identificación',
  'reservas:escritura': 'Creación y gestión de reservas de fichas',
  'produccion:lectura': 'Indicadores agregados de producción',
  'catalogos:lectura': 'Catálogos institucionales',
  'ambulancias:lectura': 'Consulta de ambulancias',
};
function generar() {
  const secreto = crypto.randomBytes(32).toString('base64url');
  const textoPlano = `int_${crypto.randomBytes(8).toString('hex')}_${secreto}`;
  return { textoPlano, prefijo: textoPlano.slice(0, 20), hash: crypto.createHash('sha256').update(textoPlano).digest('hex') };
}
function normalizarScopes(valor) {
  const valores = Array.isArray(valor) ? valor : String(valor ?? '').split(',');
  return [...new Set(valores.map((v) => String(v).trim()).filter((v) => Object.hasOwn(SCOPES, v)))];
}
module.exports = { SCOPES, generar, normalizarScopes };
