#!/usr/bin/env node
/**
 * Registra (de forma idempotente) el modulo "Cotizaciones y Mora" en PostgreSQL:
 * sus 3 submenus y los permisos por rol (modulo_rol / menu_rol).
 *
 * Uso:  node scripts/registrar-modulo-cotizaciones.cjs
 * Requiere DATABASE_URL (backend/.env) y el cliente Prisma generado.
 * Se puede ejecutar varias veces: no duplica ni sobrescribe registros existentes.
 */
const path = require('node:path');
try { require('dotenv').config({ path: path.resolve(__dirname, '../.env') }); } catch { /* dotenv opcional */ }
const prisma = require('../src/config/prisma-client');

// Usar exactamente el mismo registro que en el despliegue por Prisma.
const sql = require('node:fs').readFileSync(path.join(__dirname,
  '../prisma/migrations/20261215100000_cotizaciones_menu/migration.sql'), 'utf8');

const MODULO_PROTEGIDO_METAS_ID = 37; // Seguimiento de Metas: nunca modificar

async function ubicarDebajoHistoriaClinica() {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('LOCK TABLE modulos IN SHARE ROW EXCLUSIVE MODE');
    const [historia] = await tx.$queryRaw`SELECT mdl_orden FROM modulos WHERE mdl_ruta = '/historia-clinica' LIMIT 1`;
    const ordenObjetivo = Number.isFinite(Number(historia?.mdl_orden))
      ? Number(historia.mdl_orden) + 1
      : 6;
    const [modulo] = await tx.$queryRaw`SELECT mdl_id, mdl_grupo, mdl_orden FROM modulos WHERE mdl_ruta = '/cotizaciones' LIMIT 1`;
    if (!modulo) return;
    const [colision] = await tx.$queryRaw`
      SELECT COUNT(*)::int AS total
      FROM modulos
      WHERE mdl_grupo = 'EMR'
        AND mdl_orden = ${ordenObjetivo}
        AND mdl_ruta <> '/cotizaciones'
        AND mdl_id <> ${MODULO_PROTEGIDO_METAS_ID}`;
    const yaUbicado = modulo.mdl_grupo === 'EMR'
      && Number(modulo.mdl_orden) === ordenObjetivo
      && Number(colision?.total || 0) === 0;
    if (yaUbicado) return;
    if (Number(colision?.total || 0) > 0) {
      await tx.$executeRaw`
        UPDATE modulos
        SET mdl_orden = mdl_orden + 1
        WHERE mdl_grupo = 'EMR'
          AND mdl_orden >= ${ordenObjetivo}
          AND mdl_ruta <> '/cotizaciones'
          AND mdl_id <> ${MODULO_PROTEGIDO_METAS_ID}`;
    }
    await tx.$executeRaw`
      UPDATE modulos
      SET mdl_grupo = 'EMR', mdl_orden = ${ordenObjetivo}
      WHERE mdl_id = ${Number(modulo.mdl_id)} AND mdl_id <> ${MODULO_PROTEGIDO_METAS_ID}`;
  });
}

prisma.$executeRawUnsafe(sql)
  .then(() => ubicarDebajoHistoriaClinica())
  .then(() => console.log('Registro de Cotizaciones y Mora completado.'))
  .catch(error => { console.error('No se pudo registrar el modulo:', error.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
