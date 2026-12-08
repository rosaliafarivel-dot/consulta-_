// Sólo para pruebas opt-in: esquema efímero, nunca cambios en expedientes de public.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { PrismaClient } = require('@prisma/client');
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
    'roles', 'usuarios', 'empresas', 'modulos', 'modulo_rol',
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
  const sqlBase = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261128200000_cotizaciones_portal_mora/migration.sql'), 'utf8');
  const idxTriggers = sqlBase.indexOf('-- Funciones y triggers institucionales de Cotizaciones');
  const sqlVistas = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261128210000_cotizaciones_vistas_y_controles/migration.sql'), 'utf8');
  const sqlDocumentos = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261202150000_trazabilidad_documental/migration.sql'), 'utf8');
  const sqlPagadores = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261204150000_gestion_representante_pagador/migration.sql'), 'utf8');
  const sqlObservadas = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261207120000_rectificar_declaracion_observada/migration.sql'), 'utf8');
  for (const rawSql of [idxTriggers >= 0 ? sqlBase.slice(idxTriggers) : '', sqlVistas, sqlDocumentos, sqlPagadores, sqlObservadas]) {
    const sql = rawSql.replace(/^(?:--.*|BEGIN;|COMMIT;)$/gm, '');
    let inicio = 0, bloque = false;
    await p.$transaction(async tx => {
      for (const m of sql.matchAll(/\$\$|;/g)) {
        if (m[0] === '$$') bloque = !bloque;
        else if (!bloque) {
          const stmt = sql.slice(inicio, m.index + 1).trim();
          if (stmt && stmt !== ';') await tx.$executeRawUnsafe(stmt);
          inicio = m.index + 1;
        }
      }
    });
  }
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
