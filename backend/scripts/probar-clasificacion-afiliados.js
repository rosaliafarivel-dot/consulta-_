const path = require('path');
const { spawnSync } = require('child_process');
const { generarSql } = require('./generar-sql-afiliados-sede');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const [base, bin] = process.argv.slice(2);
if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(base || '') || !bin) throw new Error('Indica una base de revisión y el directorio bin de PostgreSQL.');
const url = new URL(process.env.DATABASE_URL);
if (decodeURIComponent(url.pathname.slice(1)) === base) throw new Error('No probar sobre la base origen.');
const env = { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432',
  PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: base };
if (url.searchParams.get('sslmode')) env.PGSSLMODE = url.searchParams.get('sslmode');
const cuerpo = generarSql().replace(/^BEGIN;$/m, '').replace(/^COMMIT;$/m, '');
const sql = `BEGIN;
CREATE TEMP TABLE casos_sedes (nombre text, regional text, destino text, conservar boolean) ON COMMIT DROP;
INSERT INTO casos_sedes VALUES
 ('SINREGIONAL', NULL, 'Oficina Nacional -', false),
 ('HOSPITAL', 'HOSPITAL - OBRAJES', 'Hospital de segundo nivel de Obrajes -', false),
 ('TARIJA', 'Regional Tarija', 'Regional Tarija -', false),
 ('RIBERALTA', 'BÉNI / Riberalta', 'Regional Riberalta -', false),
 ('HIJO', NULL, 'Hospital de segundo nivel de Obrajes -', false),
 ('DESCONOCIDO', 'Oficina imaginaria', 'Oficina Nacional -', false),
 ('CONSERVAR', 'Hospital Obrajes', 'Regional Tarija -', true);
CREATE TEMP TABLE personas_prueba_sedes ON COMMIT DROP AS
WITH nuevas AS (
 INSERT INTO personas (per_nombres, per_primer_apellido, per_fecha_nacimiento, per_sexo,
    per_actualizado_en, per_establecimiento_id)
 SELECT nombre, 'PRUEBACLASESEDE', '1990-01-01', 'M', NOW(),
    CASE WHEN conservar THEN (SELECT stb_id FROM establecimientos WHERE stb_nombre LIKE 'Regional Tarija -%') ELSE NULL END
 FROM casos_sedes RETURNING per_id, per_nombres
) SELECT * FROM nuevas;
INSERT INTO afiliaciones (afl_persona_id, afl_ente_gestor, afl_condicion, afl_fecha_inicio, afl_estado, afl_regional)
 SELECT p.per_id, 'Caja de Salud de Caminos y R.A.', 'DERECHOHABIENTE', '2020-01-01', 'ACTIVA', c.regional
 FROM personas_prueba_sedes p JOIN casos_sedes c ON p.per_nombres = c.nombre WHERE c.regional IS NOT NULL;
INSERT INTO relaciones_familiares (rlf_titular_persona_id, rlf_beneficiario_persona_id, rlf_parentesco, rlf_fecha_inicio, rlf_estado)
 SELECT t.per_id, h.per_id, 'HIJO', '2020-01-01', 'PENDIENTE'
 FROM personas_prueba_sedes t CROSS JOIN personas_prueba_sedes h WHERE t.per_nombres='HOSPITAL' AND h.per_nombres='HIJO';
${cuerpo}
DO $casos$ BEGIN
 IF EXISTS (SELECT 1 FROM personas_prueba_sedes p JOIN casos_sedes c ON c.nombre=p.per_nombres
   JOIN personas real ON real.per_id=p.per_id LEFT JOIN establecimientos s ON s.stb_id=real.per_establecimiento_id
   WHERE s.stb_nombre IS NULL OR s.stb_nombre NOT LIKE c.destino || '%') THEN
   RAISE EXCEPTION 'La clasificación no respeta los casos previstos';
 END IF;
END $casos$;
ROLLBACK;`;
const r = spawnSync(path.join(bin, process.platform === 'win32' ? 'psql.exe' : 'psql'), ['-X', '-v', 'ON_ERROR_STOP=1', '--quiet'],
  { env, input: sql, encoding: 'utf8', windowsHide: true });
if (r.status !== 0) { console.error(r.stderr || 'No se pudo ejecutar psql.'); process.exitCode = 1; }
else console.log('OK: hospital, Tarija, Riberalta, herencia del titular, Oficina Nacional por falta de datos/texto desconocido y asignaciones conservadas. ROLLBACK.');
