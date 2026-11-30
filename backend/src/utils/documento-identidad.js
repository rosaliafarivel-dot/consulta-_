const ALIAS = {
  CI: 'CI', CE: 'CIE', CIE: 'CIE', CN: 'CERT_NAC', CERT_NAC: 'CERT_NAC',
  CERTIFICADO_NACIMIENTO: 'CERT_NAC', PAS: 'PAS', PASAPORTE: 'PAS', OTRO: 'OTRO',
};
function normalizarTipoDocumento(valor = 'CI') {
  const texto = String(valor ?? 'CI').trim().toUpperCase() || 'CI';
  return ALIAS[texto] || texto;
}
function tiposEquivalentes(valor) {
  const tipo = normalizarTipoDocumento(valor);
  const valores = Object.keys(ALIAS).filter(k => ALIAS[k] === tipo);
  return valores.length ? valores : [tipo];
}
function filtroTipoDocumento(valor) {
  const valores = tiposEquivalentes(valor);
  return valores.length === 1 ? valores[0] : { in: valores };
}
module.exports = { normalizarTipoDocumento, tiposEquivalentes, filtroTipoDocumento };
