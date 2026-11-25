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
  for (const tabla of ['roles', 'usuarios', 'empresas', 'modulos', 'modulo_rol', 'planillas_salarios', 'detalles_aporte', 'liquidaciones_mora', 'matriz_control_aportes', 'afiliaciones', 'personas', ...tablasAdicionales]) {
    await p.$executeRawUnsafe(`CREATE TABLE "${esquema}"."${tabla}" (LIKE public."${tabla}" INCLUDING ALL)`);
    const columnas = await p.$queryRaw`SELECT column_name FROM information_schema.columns WHERE table_schema = ${esquema} AND table_name = ${tabla} AND column_default LIKE 'nextval(%'`;
    for (const c of columnas) {
      const secuencia = `${tabla}_${c.column_name}_qa`;
      await p.$executeRawUnsafe(`CREATE SEQUENCE "${esquema}"."${secuencia}" START WITH 950000`);
      await p.$executeRawUnsafe(`ALTER TABLE "${esquema}"."${tabla}" ALTER COLUMN "${c.column_name}" SET DEFAULT nextval('"${esquema}"."${secuencia}"')`);
    }
  }
  // Reproducir la migración aditiva desde la estructura anterior, sólo en este esquema verificado.
  for (const columna of ['codigoTramite', 'portalDatos', 'presentadaEn', 'clavePresentacion', 'versionPortal']) {
    await p.$executeRawUnsafe(`ALTER TABLE "${esquema}".planillas_salarios DROP COLUMN IF EXISTS "${columna}"`);
  }
  for (const migracion of ['20261111120000_gestion_planillas_documental', '20261112090000_integracion_portal', '20261112100000_proteger_presentacion', '20261113090000_confiabilidad_portal', '20261124120000_revision_excepcional', '20261124170000_control_cierre_excepcional', '20261124200000_motivos_revision_documental', '20261125120000_revision_consolidada']) {
    const sql = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations', migracion, 'migration.sql'), 'utf8').replace(/^(?:--.*|BEGIN;|COMMIT;)$/gm, '');
    let inicio = 0, bloque = false;
    await p.$transaction(async tx => {
      for (const m of sql.matchAll(/\$\$|;/g)) {
        if (m[0] === '$$') bloque = !bloque;
        else if (!bloque) { await tx.$executeRawUnsafe(sql.slice(inicio, m.index + 1)); inicio = m.index + 1; }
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
