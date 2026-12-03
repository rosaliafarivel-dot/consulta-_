const REGIONALES_LA_PAZ = new Set([
  'LA PAZ',
  'REGIONAL LA PAZ',
  'REGIONAL DE LA PAZ',
  'EL ALTO',
  'REGIONAL EL ALTO',
  'REGIONAL DE EL ALTO',
  'REGIONAL DEL ALTO',
]);

function normalizarRegional(valor) {
  const nombre = String(valor ?? '').trim().replace(/\s+/g, ' ');
  if (!nombre) return null;
  return REGIONALES_LA_PAZ.has(nombre.toUpperCase()) ? 'La Paz' : nombre;
}

module.exports = { normalizarRegional };
