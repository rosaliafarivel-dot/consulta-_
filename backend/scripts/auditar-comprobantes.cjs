// Informe de solo lectura para ejecutar antes del despliegue.
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
const { normalizar } = require('../src/modules/gestion-planillas/comprobantes');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const db = new PrismaClient();

async function auditar() {
  const filas = await db.$queryRaw`
    SELECT d."pagoVerificado"->>'comprobante' AS numero,
      d.id || ':PAGO:principal' AS propietario, 'verificacion' AS origen, d.id AS referencia
    FROM gestion_declaraciones d WHERE d."pagoVerificado"->>'comprobante' IS NOT NULL
    UNION ALL
    SELECT r.datos->'pago'->>'comprobante', dec."declaracionId" || ':PAGO:principal', 'recibo', r.id
    FROM gestion_recibos r JOIN gestion_decisiones dec ON dec.id = r."decisionId"
    WHERE r.datos->'pago'->>'comprobante' IS NOT NULL
    UNION ALL
    SELECT partes[2], 'ventanilla:' || partes[1], 'ventanilla', m.mca_id::text
    FROM matriz_control_aportes m CROSS JOIN LATERAL regexp_match(m.mca_observaciones,
      ${String.raw`^Aprobada y sellada en ventanilla mediante Planilla #([0-9]+)\. Depósito: (.+) \([^\r\n]*\) por Bs [0-9.]+\.$`}) AS partes
    WHERE partes[2] IS NOT NULL`;
  const grupos = new Map();
  const sinIdentificador = [];
  for (const { numero, ...registro } of filas) {
    const clave = numero ? normalizar(numero) : '';
    if (!clave || (registro.origen === 'ventanilla' && clave === 'S/N')) { sinIdentificador.push(registro); continue; }
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(registro);
  }
  const conflictos = [...grupos.values()].filter(registros => new Set(registros.map(r => r.propietario)).size > 1);
  console.log(JSON.stringify({ referenciasExaminadas: filas.length, numerosIdentificables: grupos.size, conflictos, sinIdentificador }, null, 2));
  if (conflictos.length) process.exitCode = 1;
}

auditar().catch(error => {
  console.error('No se pudo auditar el histórico:', error.code || error.name);
  process.exitCode = 2;
}).finally(() => db.$disconnect());
