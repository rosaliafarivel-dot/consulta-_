/** Ejecuta el SQL nuevo sólo en una copia, revierte todos los cambios de filas. */
const path = require('path');
const { spawnSync } = require('child_process');
const assert = require('assert/strict');
const { generar } = require('./generar-sql-principal-limpieza');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const [base, bin] = process.argv.slice(2);
if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(base || '')) throw new Error('Use una copia de revisión');
const url = new URL(process.env.DATABASE_URL);
if (decodeURIComponent(url.pathname.slice(1)) === base) throw new Error('No probar sobre la fuente');
const env = { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432', PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: base };
const psql = path.join(bin, process.platform === 'win32' ? 'psql.exe' : 'psql');
const cuerpo = generar().replace(/^BEGIN;$/m, '').replace(/^SET TRANSACTION ISOLATION LEVEL READ COMMITTED;$/m, '').replace(/^COMMIT;$/m, '');
const ejecutar = sql => spawnSync(psql, ['-X', '-q', '-v', 'ON_ERROR_STOP=1'], { env, input: sql, encoding: 'utf8', windowsHide: true, maxBuffer: 2 * 1024 * 1024 });
const sql = `BEGIN;
CREATE TEMP TABLE conteos_previos AS SELECT
 (SELECT count(*) FROM personas) AS personas, (SELECT count(*) FROM usuarios) AS usuarios,
 (SELECT count(*) FROM reservas) AS reservas;
CREATE TEMP TABLE pruebas_catalogo (id integer, clase text);
WITH creado AS (INSERT INTO establecimientos (stb_nombre, stb_tipo, stb_departamento, stb_ciudad, stb_direccion, stb_telefono, stb_nivel, stb_ente_gestor, stb_estado)
 VALUES ('PRUEBA CATALOGO VACIA', 'oficina', 'La Paz', 'La Paz', '', '', '', 'Prueba', 'activo') RETURNING stb_id)
 INSERT INTO pruebas_catalogo SELECT stb_id, 'vacia' FROM creado;
WITH creado AS (INSERT INTO establecimientos (stb_nombre, stb_tipo, stb_departamento, stb_ciudad, stb_direccion, stb_telefono, stb_nivel, stb_ente_gestor, stb_estado)
 VALUES ('PRUEBA CATALOGO CON REFERENCIA', 'oficina', 'La Paz', 'La Paz', '', '', '', 'Prueba', 'activo') RETURNING stb_id)
 INSERT INTO pruebas_catalogo SELECT stb_id, 'referenciada' FROM creado;
CREATE TABLE public.prueba_dependencia_cascade (establecimiento_id integer REFERENCES establecimientos(stb_id) ON DELETE CASCADE);
INSERT INTO prueba_dependencia_cascade SELECT id FROM pruebas_catalogo WHERE clase='referenciada';
WITH creada AS (INSERT INTO farmadoc_sucursales (fds_nombre, fds_departamento_id, fds_activo)
 SELECT 'PRUEBA FARMACIA VACIA', fdd_id, true FROM farmadoc_departamentos ORDER BY fdd_id LIMIT 1 RETURNING fds_id)
 INSERT INTO pruebas_catalogo SELECT fds_id, 'farmacia' FROM creada;
INSERT INTO pruebas_catalogo SELECT stb_id, 'oficial' FROM establecimientos WHERE stb_nombre='Oficina Nacional - Caja de Salud de Caminos y R.A.';
UPDATE establecimientos SET stb_nombre='Oficina Nacional' WHERE stb_id IN (SELECT id FROM pruebas_catalogo WHERE clase='oficial');
${cuerpo}
DO $verificar$
BEGIN
 IF EXISTS (SELECT 1 FROM establecimientos WHERE stb_id IN (SELECT id FROM pruebas_catalogo WHERE clase='vacia')) THEN RAISE EXCEPTION 'No se borro la prueba vacia'; END IF;
 IF EXISTS (SELECT 1 FROM farmadoc_sucursales WHERE fds_id IN (SELECT id FROM pruebas_catalogo WHERE clase='farmacia')) THEN RAISE EXCEPTION 'No se borro la sucursal vacia'; END IF;
 IF NOT EXISTS (SELECT 1 FROM establecimientos WHERE stb_id IN (SELECT id FROM pruebas_catalogo WHERE clase='referenciada') AND stb_estado='inactivo') THEN RAISE EXCEPTION 'No se conservo la prueba vinculada'; END IF;
 IF (SELECT count(*) FROM prueba_dependencia_cascade) <> 1 THEN RAISE EXCEPTION 'Se ejecuto cascade'; END IF;
 IF NOT EXISTS (SELECT 1 FROM establecimientos WHERE stb_id IN (SELECT id FROM pruebas_catalogo WHERE clase='oficial') AND stb_nombre='Oficina Nacional - Caja de Salud de Caminos y R.A.') THEN RAISE EXCEPTION 'Se perdio el ID oficial'; END IF;
 IF (SELECT count(*) FROM establecimientos WHERE stb_estado='activo') <> 16 OR (SELECT count(*) FROM farmadoc_sucursales WHERE fds_activo) <> 16 THEN RAISE EXCEPTION 'Catalogo incompleto'; END IF;
 IF (SELECT personas FROM conteos_previos) <> (SELECT count(*) FROM personas) OR (SELECT usuarios FROM conteos_previos) <> (SELECT count(*) FROM usuarios) OR (SELECT reservas FROM conteos_previos) <> (SELECT count(*) FROM reservas) THEN RAISE EXCEPTION 'Se modificaron datos de negocio'; END IF;
END $verificar$;
DROP TABLE integra_limpieza_sedes;
${cuerpo}
ROLLBACK;`;
const positivo = ejecutar(sql);
assert.equal(positivo.status, 0, positivo.stderr);
const ambiguo = ejecutar(`BEGIN;
INSERT INTO establecimientos (stb_nombre, stb_tipo, stb_departamento, stb_ciudad, stb_direccion, stb_telefono, stb_nivel, stb_ente_gestor, stb_estado)
 SELECT stb_nombre,stb_tipo,stb_departamento,stb_ciudad,stb_direccion,stb_telefono,stb_nivel,stb_ente_gestor,stb_estado FROM establecimientos WHERE stb_nombre='Oficina Nacional - Caja de Salud de Caminos y R.A.';
${cuerpo}
ROLLBACK;`);
assert.notEqual(ambiguo.status, 0); assert(ambiguo.stderr.includes('Establecimientos ambiguos'), ambiguo.stderr);
console.log('OK: limpieza de catalogos vacios, conservacion de referencias incluso CASCADE, alias con ID preservado, 16 sedes, repeticion y rechazo de duplicados. Cambios revertidos con ROLLBACK.');
