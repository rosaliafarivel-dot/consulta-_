// Sólo para pruebas opt-in: esquema efímero, nunca cambios en expedientes de public.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PrismaClient } = require('.prisma/integra-app-client');
async function preparar({ tablasAdicionales = [] } = {}) {
  if (process.env.GESTION_INTEGRATION !== '1') throw new Error('Pruebas de integración no habilitadas');
  const originalUrl = process.env.DATABASE_URL;
  if (!['localhost', '127.0.0.1'].includes(new URL(originalUrl).hostname)) throw new Error('La integración requiere PostgreSQL local de pruebas.');
  const control = new PrismaClient();
  const esquema = `gp_test_${crypto.randomBytes(8).toString('hex')}`;
  await control.$executeRawUnsafe(`CREATE SCHEMA "${esquema}"`);
  const url = new URL(process.env.DATABASE_URL); url.searchParams.set('schema', esquema); process.env.DATABASE_URL = url.toString();
  const p = require('../../config/prisma-client');
  try {
  for (const tabla of new Set([
    'roles', 'usuarios', 'empresas', 'modulos', 'modulo_rol', 'usuarios_modulos',
    'expedientes_documentales', 'documentos_emitidos', 'movimientos_documentales',
    'gestion_representantes_pagador', 'eventos_trazabilidad', 'eventos_auditoria',
    'planillas_salarios', 'detalles_aporte', 'liquidaciones_mora', 'matriz_control_aportes',
    'afiliaciones', 'personas', 'portal_accesos', 'portal_sincronizacion',
    'mora_congelamientos', 'informes_coactivos', 'convenios_pago', 'cuotas_convenio',
    'gestion_declaraciones', 'gestion_documentos', 'gestion_verificaciones',
    'gestion_reservas_comprobantes', 'gestion_decisiones', 'gestion_recibos',
    'gestion_operaciones', 'gestion_operacion_periodos', 'gestion_operacion_comprobantes',
    'gestion_operacion_evidencias', 'gestion_eventos',
    'portal_planilla_validacion', 'portal_planilla_validacion_evento',
    ...tablasAdicionales,
  ])) {
    await p.$executeRawUnsafe(`CREATE TABLE "${esquema}"."${tabla}" (LIKE public."${tabla}" INCLUDING ALL)`);
    const columnas = await p.$queryRaw`SELECT column_name FROM information_schema.columns WHERE table_schema = ${esquema} AND table_name = ${tabla} AND column_default LIKE 'nextval(%'`;
    for (const c of columnas) {
      const secuencia = `${tabla}_${c.column_name}_qa`;
      await p.$executeRawUnsafe(`CREATE SEQUENCE "${esquema}"."${secuencia}" START WITH 950000`);
      await p.$executeRawUnsafe(`ALTER TABLE "${esquema}"."${tabla}" ALTER COLUMN "${c.column_name}" SET DEFAULT nextval('"${esquema}"."${secuencia}"')`);
    }
  }
  // PostgreSQL LIKE conserva el tipo original. Prisma busca el enum en el esquema aislado.
  await p.$executeRawUnsafe(`CREATE TYPE "EstadoDocumentoEmitido" AS ENUM ('VIGENTE', 'SUSTITUIDO', 'ANULADO')`);
  await p.$executeRawUnsafe('ALTER TABLE documentos_emitidos ALTER COLUMN estado DROP DEFAULT');
  await p.$executeRawUnsafe(`ALTER TABLE documentos_emitidos
    ALTER COLUMN estado TYPE "EstadoDocumentoEmitido" USING estado::text::"EstadoDocumentoEmitido",
    ALTER COLUMN estado SET DEFAULT 'VIGENTE'`);
  await p.$executeRawUnsafe(`ALTER TABLE movimientos_documentales
    ALTER COLUMN estado_previo TYPE "EstadoDocumentoEmitido" USING estado_previo::text::"EstadoDocumentoEmitido",
    ALTER COLUMN estado_nuevo TYPE "EstadoDocumentoEmitido" USING estado_nuevo::text::"EstadoDocumentoEmitido"`);
  const sqlVistas = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261215090000_cotizaciones_recibos_periodos/migration.sql'), 'utf8');
  await p.$executeRawUnsafe(sqlVistas);
  const sincronizacion = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261215093000_cotizaciones_sincronizacion/migration.sql'), 'utf8');
  const sentencias = sincronizacion.match(/CREATE FUNCTION[\s\S]*?\$\$;|CREATE TRIGGER[^;]+;/g);
  for (const sentencia of sentencias) await p.$executeRawUnsafe(sentencia);
  return { p, esquema, async cerrar() {
    await p.$disconnect();
    if (/^gp_test_[a-f0-9]{16}$/.test(esquema)) await control.$executeRawUnsafe(`DROP SCHEMA "${esquema}" CASCADE`);
    await control.$disconnect();
    process.env.DATABASE_URL = originalUrl;
  } };
  } catch (error) {
    await p.$disconnect();
    if (/^gp_test_[a-f0-9]{16}$/.test(esquema)) await control.$executeRawUnsafe(`DROP SCHEMA "${esquema}" CASCADE`);
    await control.$disconnect(); process.env.DATABASE_URL = originalUrl;
    throw error;
  }
}
module.exports = { preparar };
