/** Pruebas reales de SQL en una base de revisión. Todos los cambios de filas se revierten. */
const path = require('path');
const { spawnSync } = require('child_process');
const { generarSql } = require('./generar-sql-sedes');
const catalogo = require('../config/sedes-institucionales.json');
const totalSedes = catalogo.sedes.length;
const totalDepartamentos = new Set(catalogo.sedes.map(s => s.departamento)).size;
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const [base, bin] = process.argv.slice(2);
if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(base || '') || !bin) {
  throw new Error('Indica una base integra_revision_sedes_ y el directorio bin de PostgreSQL.');
}
const url = new URL(process.env.DATABASE_URL);
if (decodeURIComponent(url.pathname.slice(1)) === base) throw new Error('No probar sobre la base origen.');
const entorno = {
  ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432',
  PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: base,
};
if (url.searchParams.get('sslmode')) entorno.PGSSLMODE = url.searchParams.get('sslmode');
const cuerpo = hospital => generarSql(hospital).split('BEGIN;')[1].split('COMMIT;')[0];
const comprobar = cantidad => `
DO $verificar$ BEGIN
  IF (SELECT count(*) FROM establecimientos WHERE stb_estado = 'activo') <> ${cantidad}
    OR (SELECT count(*) FROM farmadoc_sucursales WHERE fds_activo) <> ${cantidad}
    OR (SELECT count(*) FROM farmadoc_departamentos WHERE fdd_activo) <> ${cantidad === 1 ? 1 : totalDepartamentos} THEN
    RAISE EXCEPTION 'Cantidad incorrecta';
  END IF;
END $verificar$;`;
const ejecutar = sql => spawnSync(path.join(bin, process.platform === 'win32' ? 'psql.exe' : 'psql'),
  ['-X', '-v', 'ON_ERROR_STOP=1', '--quiet'], { env: entorno, input: sql, encoding: 'utf8', windowsHide: true });

const resultado = ejecutar(`BEGIN;
CREATE TEMP TABLE conteos_sedes AS SELECT
  (SELECT count(*) FROM usuarios) AS usuarios,
  (SELECT count(*) FROM farmadoc_movimientos) AS movimientos,
  (SELECT count(*) FROM reservas) AS reservas;
-- Fuerza altas reales ademas de actualizaciones, sin borrar referencias historicas.
UPDATE establecimientos SET stb_nombre = 'Revision antigua ' || stb_id;
UPDATE farmadoc_sucursales SET fds_nombre = 'Revision antigua ' || fds_id;
${cuerpo(false)} ${comprobar(totalSedes)}
CREATE TEMP TABLE tamanos_catalogo AS SELECT
  (SELECT count(*) FROM establecimientos) AS establecimientos,
  (SELECT count(*) FROM farmadoc_sucursales) AS sucursales;
CREATE TEMP TABLE alias_sede AS SELECT fds_id FROM farmadoc_sucursales
  WHERE fds_nombre = 'Regional La Paz / Sopocachi - Caja de Salud de Caminos y R.A.';
UPDATE farmadoc_sucursales SET fds_nombre = 'La Paz' WHERE fds_id IN (SELECT fds_id FROM alias_sede);
${cuerpo(false)} ${comprobar(totalSedes)}
DO $alias$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM farmadoc_sucursales WHERE fds_id IN (SELECT fds_id FROM alias_sede)
    AND fds_nombre = 'Regional La Paz / Sopocachi - Caja de Salud de Caminos y R.A.') THEN
    RAISE EXCEPTION 'No se conservo el ID de la sucursal reconocida por alias';
  END IF;
END $alias$;
${cuerpo(true)} ${comprobar(1)}
${cuerpo(false)} ${comprobar(totalSedes)}
DO $conservar$ BEGIN
  IF (SELECT usuarios FROM conteos_sedes) <> (SELECT count(*) FROM usuarios)
    OR (SELECT movimientos FROM conteos_sedes) <> (SELECT count(*) FROM farmadoc_movimientos)
    OR (SELECT reservas FROM conteos_sedes) <> (SELECT count(*) FROM reservas)
    OR (SELECT establecimientos FROM tamanos_catalogo) <> (SELECT count(*) FROM establecimientos)
    OR (SELECT sucursales FROM tamanos_catalogo) <> (SELECT count(*) FROM farmadoc_sucursales) THEN
    RAISE EXCEPTION 'Se alteraron datos de negocio o se duplicaron sedes';
  END IF;
END $conservar$;
ROLLBACK;`);
if (resultado.status !== 0) {
  process.stderr.write(resultado.stderr || 'No se pudo ejecutar psql.\n');
  process.exitCode = 1;
} else {
  console.log('OK: principal, repeticion, hospital, regreso a principal y conservacion de datos; ROLLBACK.');
  const duplicado = ejecutar(`BEGIN;
${cuerpo(false)}
INSERT INTO establecimientos (stb_nombre, stb_tipo, stb_departamento, stb_ciudad, stb_direccion,
  stb_telefono, stb_nivel, stb_ente_gestor, stb_estado)
SELECT stb_nombre, stb_tipo, stb_departamento, stb_ciudad, stb_direccion,
  stb_telefono, stb_nivel, stb_ente_gestor, stb_estado FROM establecimientos
  WHERE stb_estado = 'activo' ORDER BY stb_id LIMIT 1;
${cuerpo(false)} ROLLBACK;`);
  if (duplicado.status === 0 || !duplicado.stderr.includes('Establecimiento duplicado')) {
    console.error('No se rechazo el catalogo ambiguo como se esperaba.');
    process.exitCode = 1;
  } else console.log('OK: duplicados rechazados y transaccion abortada.');
}
