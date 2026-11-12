// Adaptador reservado para el formato institucional definitivo.
// Los recibos anteriores se conservan en almacenamiento; no se emiten formatos provisionales.
const { falla } = require('./reglas');
function disponibilidad() { return { habilitado: false, estado: 'PENDIENTE_FORMATO_INSTITUCIONAL' }; }
async function generarRecibo() { falla('Formato institucional pendiente de incorporar.', 501); }
module.exports = { disponibilidad, generarRecibo };
