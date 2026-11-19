/** Genera SQL de catálogo y limpieza conservadora; no conecta a PostgreSQL. */
const fs = require('fs');
const path = require('path');
const catalogo = require('../config/sedes-institucionales.json');
const alias = require('../config/alias-sedes-afiliacion.json');
const { generarSql } = require('./generar-sql-sedes');
function generar() {
  const oficiales = JSON.stringify(catalogo.sedes.map(s => ({ ...s, alias: [...new Set([s.nombre, ...(alias[s.codigo] || []), ...s.aliasFarmacia])] }))).replace(/'/g, "''");
  const original = generarSql(false);
  const principal = original.slice(original.indexOf('DO $sedes$'), original.indexOf('COMMIT;'));
  return `-- INTEGRA: PRINCIPAL, LIMPIEZA DEL CATALOGO ANTERIOR Y ALTA DE 16 SEDES
-- Base prevista: integra, servidor principal de PRODUCCION. Respaldar antes.
-- Ejecutar TODO en Query Tool (F5). Si falla: ROLLBACK; y revisar el mensaje.
-- Elimina filas de catalogo fuera de la lista confirmada que NO tengan FK relacionadas.
-- Las utilizadas se conservan INACTIVAS. NO borra pacientes, cuentas ni reportes.
-- No usa CASCADE, TRUNCATE ni asigna datos historicos a otra sede.
-- No crea la opcion virtual Servidor principal ni sincroniza bases.
BEGIN;
SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';
SET LOCAL search_path = public, pg_catalog;
LOCK TABLE establecimientos, farmadoc_departamentos, farmadoc_sucursales IN SHARE ROW EXCLUSIVE MODE;

CREATE TEMP TABLE integra_limpieza_sedes (
  catalogo text, id integer, nombre text, accion text, referencias bigint
) ON COMMIT DROP;

CREATE OR REPLACE FUNCTION pg_temp.integra_nombre_sede(text) RETURNS text
LANGUAGE sql IMMUTABLE AS $norm$
  SELECT regexp_replace(translate(lower(coalesce($1, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]+', '', 'g')
$norm$;

-- Se comprueban TODAS las FK declaradas, incluidas las de sedes de módulos.
CREATE OR REPLACE FUNCTION pg_temp.integra_referencias_sede(p_tabla regclass, p_columna text, p_id integer)
RETURNS bigint LANGUAGE plpgsql AS $refs$
DECLARE r record; n bigint; total bigint := 0;
BEGIN
  FOR r IN
    SELECT k.conrelid::regclass AS tabla, a.attname AS columna,
      cardinality(k.conkey) AS cantidad, b.attname AS destino
    FROM pg_constraint k
    JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
    JOIN pg_attribute b ON b.attrelid = k.confrelid AND b.attnum = k.confkey[1]
    WHERE k.contype = 'f' AND k.confrelid = p_tabla
  LOOP
    IF r.cantidad <> 1 OR r.destino <> p_columna THEN
      RAISE EXCEPTION 'Referencia no simple a % desde %. Se cancela la limpieza para revision.', p_tabla, r.tabla;
    END IF;
    EXECUTE format('SELECT count(*) FROM %s WHERE %I = $1', r.tabla, r.columna) INTO n USING p_id;
    total := total + n;
  END LOOP;
  RETURN total;
END $refs$;

DO $normalizar$
DECLARE sedes jsonb := '${oficiales}'::jsonb; sede jsonb; ids integer[]; n integer;
BEGIN
  -- Conservar IDs de sedes reconocidas por nombre exacto normalizado y departamento.
  -- Si hay dos equivalentes no se fusionan ni se borran: se cancela toda la transaccion.
  FOR sede IN SELECT value FROM jsonb_array_elements(sedes) LOOP
    SELECT array_agg(stb_id) INTO ids FROM establecimientos
      WHERE pg_temp.integra_nombre_sede(stb_departamento) = pg_temp.integra_nombre_sede(sede->>'departamento')
      AND pg_temp.integra_nombre_sede(stb_nombre) IN
        (SELECT pg_temp.integra_nombre_sede(value) FROM jsonb_array_elements_text(sede->'alias'));
    IF coalesce(cardinality(ids), 0) > 1 THEN RAISE EXCEPTION 'Establecimientos ambiguos para %: IDs %. Revisar antes de continuar.', sede->>'nombre', ids; END IF;
    IF cardinality(ids) = 1 THEN UPDATE establecimientos SET stb_nombre = sede->>'nombre' WHERE stb_id = ids[1]; END IF;
    SELECT array_agg(s.fds_id) INTO ids FROM farmadoc_sucursales s
      JOIN farmadoc_departamentos d ON d.fdd_id = s.fds_departamento_id
      WHERE pg_temp.integra_nombre_sede(d.fdd_nombre) = pg_temp.integra_nombre_sede(sede->>'departamento')
      AND pg_temp.integra_nombre_sede(s.fds_nombre) IN
        (SELECT pg_temp.integra_nombre_sede(value) FROM jsonb_array_elements_text(sede->'alias'));
    IF coalesce(cardinality(ids), 0) > 1 THEN RAISE EXCEPTION 'Sucursales ambiguas para %: IDs %. Revisar antes de continuar.', sede->>'nombre', ids; END IF;
    IF cardinality(ids) = 1 THEN UPDATE farmadoc_sucursales SET fds_nombre = sede->>'nombre' WHERE fds_id = ids[1]; END IF;
  END LOOP;
END $normalizar$;

DO $limpieza$
DECLARE sedes jsonb := '${JSON.stringify(catalogo.sedes.map(s=>s.nombre)).replace(/'/g,"''")}'::jsonb;
  fila record; n bigint;
BEGIN
  -- FOR UPDATE impide nuevas FK a una fila mientras se comprueba su uso y se borra.
  FOR fila IN SELECT fds_id AS id, fds_nombre AS nombre FROM farmadoc_sucursales
    WHERE fds_nombre NOT IN (SELECT jsonb_array_elements_text(sedes)) ORDER BY fds_id FOR UPDATE
  LOOP
    n := pg_temp.integra_referencias_sede('public.farmadoc_sucursales', 'fds_id', fila.id);
    IF n = 0 THEN DELETE FROM farmadoc_sucursales WHERE fds_id = fila.id;
      INSERT INTO integra_limpieza_sedes VALUES ('farmadoc_sucursales', fila.id, fila.nombre, 'ELIMINADA', n);
    ELSE UPDATE farmadoc_sucursales SET fds_activo = false WHERE fds_id = fila.id;
      INSERT INTO integra_limpieza_sedes VALUES ('farmadoc_sucursales', fila.id, fila.nombre, 'INACTIVA_CON_REFERENCIAS', n);
    END IF;
  END LOOP;
  FOR fila IN SELECT stb_id AS id, stb_nombre AS nombre FROM establecimientos
    WHERE stb_nombre NOT IN (SELECT jsonb_array_elements_text(sedes)) ORDER BY stb_id FOR UPDATE
  LOOP
    n := pg_temp.integra_referencias_sede('public.establecimientos', 'stb_id', fila.id);
    IF n = 0 THEN DELETE FROM establecimientos WHERE stb_id = fila.id;
      INSERT INTO integra_limpieza_sedes VALUES ('establecimientos', fila.id, fila.nombre, 'ELIMINADA', n);
    ELSE UPDATE establecimientos SET stb_estado = 'inactivo' WHERE stb_id = fila.id;
      INSERT INTO integra_limpieza_sedes VALUES ('establecimientos', fila.id, fila.nombre, 'INACTIVA_CON_REFERENCIAS', n);
    END IF;
  END LOOP;
END $limpieza$;

-- Alinear contadores para no confundir una secuencia antigua con una sede duplicada.
DO $contadores$
DECLARE fila record; secuencia text; ultimo bigint; usado boolean; maximo bigint; incremento bigint;
BEGIN
  FOR fila IN SELECT * FROM (VALUES ('establecimientos', 'stb_id'), ('farmadoc_departamentos', 'fdd_id'), ('farmadoc_sucursales', 'fds_id')) AS t(tabla, columna) LOOP
    secuencia := pg_get_serial_sequence(format('public.%I', fila.tabla), fila.columna);
    IF secuencia IS NULL THEN CONTINUE; END IF;
    SELECT seqincrement INTO incremento FROM pg_sequence WHERE seqrelid = secuencia::regclass;
    IF incremento <> 1 THEN RAISE EXCEPTION 'Secuencia % con incremento distribuido %. Revisar antes de continuar.', secuencia, incremento; END IF;
    EXECUTE format('SELECT last_value, is_called FROM %s', secuencia) INTO ultimo, usado;
    EXECUTE format('SELECT max(%I)::bigint FROM public.%I', fila.columna, fila.tabla) INTO maximo;
    IF maximo IS NOT NULL AND (maximo > ultimo OR (maximo = ultimo AND NOT usado)) THEN
      EXECUTE format('ALTER SEQUENCE %s RESTART WITH %s', secuencia, maximo + 1);
    END IF;
  END LOOP;
END $contadores$;

${principal}
-- Si ya existe la columna de sede, clasificar el catalogo de farmacia por su sede real.
DO $clasificar$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'farmadoc_sucursales' AND column_name = 'sede_establecimiento_id') THEN
    UPDATE farmadoc_sucursales s SET sede_establecimiento_id = e.stb_id
      FROM establecimientos e WHERE s.fds_nombre = e.stb_nombre AND s.fds_activo AND e.stb_estado = 'activo';
  END IF;
END $clasificar$;

-- Resultados: revisar estas tres tablas antes de cerrar Query Tool.
SELECT * FROM integra_limpieza_sedes ORDER BY catalogo, id;
SELECT current_database() AS base_aplicada, stb_id, stb_nombre, stb_estado
  FROM establecimientos WHERE stb_estado = 'activo' ORDER BY stb_nombre;
SELECT fds_id, fds_nombre, fds_activo FROM farmadoc_sucursales WHERE fds_activo ORDER BY fds_nombre;
COMMIT;
`;
}
if (require.main === module) {
  const destino = path.join(__dirname, '../../deploy/sedes/06_principal_limpiar_y_cargar_sedes.sql');
  fs.writeFileSync(destino, generar(), 'utf8'); console.log('Generado: deploy/sedes/06_principal_limpiar_y_cargar_sedes.sql');
}
module.exports = { generar };
