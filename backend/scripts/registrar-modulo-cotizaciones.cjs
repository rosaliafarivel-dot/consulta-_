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

prisma.$executeRawUnsafe(sql)
  .then(() => console.log('Registro de Cotizaciones y Mora completado.'))
  .catch(error => { console.error('No se pudo registrar el modulo:', error.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
