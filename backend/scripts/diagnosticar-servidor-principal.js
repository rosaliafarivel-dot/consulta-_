// Sólo lectura de configuración del entorno y SQL; no modifica datos.
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { diagnosticar, cargarDesdeBase } = require('../src/config/servidor-principal-local');
async function main() {
const prisma = require('../src/config/prisma-client');
try {
const sql = await cargarDesdeBase(prisma);
const estado = diagnosticar();
console.log(JSON.stringify({ servidorPrincipal: estado, configuracionSql: sql,
  siguientePaso: estado.habilitado
    ? 'Reinicie el proceso backend con estas variables. Compruebe /api/establecimientos?paraLogin=true y recargue el frontend actualizado. Sólo admite cuentas admin.'
    : 'Revise la configuración del servidor central indicada en deploy/sedes/SERVIDOR-PRINCIPAL-PRODUCCION.md. No se modificó ninguna variable ni dato.',
  requiereSucursalFisicaSQL: false, sincronizacionEntreBases: 'No configurada por esta opción' }, null, 2));
} finally { await prisma.$disconnect(); }
}
main().catch(() => { console.error('No se pudo completar el diagnóstico. No se modificaron datos.'); process.exitCode = 1; });
