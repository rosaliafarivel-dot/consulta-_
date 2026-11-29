-- INTEGRA: PRINCIPAL, LIMPIEZA DEL CATALOGO ANTERIOR Y ALTA DE 16 SEDES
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
DECLARE sedes jsonb := '[{"codigo":"LP-OFICINA-NACIONAL","nombre":"Oficina Nacional - Caja de Salud de Caminos y R.A.","tipo":"oficina","departamento":"La Paz","ciudad":"La Paz","direccion":"Calle 6 de Obrajes N° 723, Rincón Alto","telefono":"+591 2 2916539","nivel":"","aliasFarmacia":[],"alias":["Oficina Nacional - Caja de Salud de Caminos y R.A.","Oficina Nacional","Administracion Central","Oficina Nacional Administracion Central","Nacional","Central"]},{"codigo":"LP-REGIONAL-SOPOCACHI","nombre":"Regional La Paz / Sopocachi - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"La Paz","ciudad":"La Paz","direccion":"Calle Rosendo Gutiérrez N° 386, Zona Sopocachi","telefono":"+591 2 2443736","nivel":"","aliasFarmacia":["La Paz"],"alias":["Regional La Paz / Sopocachi - Caja de Salud de Caminos y R.A.","La Paz","Regional La Paz","Sopocachi","Policonsultorio Sopocachi","Regional La Paz Policonsultorio Sopocachi"]},{"codigo":"LP-HOSP-OBRAJES","nombre":"Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.","tipo":"hospital","departamento":"La Paz","ciudad":"La Paz","direccion":"Calle 14 esquina Av. 14 de Septiembre N° 489, Obrajes","telefono":"","nivel":"Segundo nivel","aliasFarmacia":[],"alias":["Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.","Hospital","Obrajes","Hospital Obrajes","Hospital de Obrajes","Hospital Caja de Salud de Caminos","Hospital de segundo nivel de Obrajes","Hospital La Paz","Hospital segundo nivel La Paz Obrajes"]},{"codigo":"CB-REGIONAL","nombre":"Regional Cochabamba - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Cochabamba","ciudad":"Cochabamba","direccion":"Calle Calancha N° 1417","telefono":"","nivel":"","aliasFarmacia":["Cochabamba"],"alias":["Regional Cochabamba - Caja de Salud de Caminos y R.A.","Cochabamba","Regional Cochabamba"]},{"codigo":"SC-REGIONAL","nombre":"Regional Santa Cruz - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Santa Cruz","ciudad":"Santa Cruz de la Sierra","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Santa Cruz"],"alias":["Regional Santa Cruz - Caja de Salud de Caminos y R.A.","Santa Cruz","Regional Santa Cruz","Santa Cruz de la Sierra"]},{"codigo":"OR-REGIONAL","nombre":"Regional Oruro - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Oruro","ciudad":"Oruro","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Oruro"],"alias":["Regional Oruro - Caja de Salud de Caminos y R.A.","Oruro","Regional Oruro"]},{"codigo":"PT-REGIONAL","nombre":"Regional Potosí - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Potosí","ciudad":"Potosí","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Potosí"],"alias":["Regional Potosí - Caja de Salud de Caminos y R.A.","Potosi","Regional Potosi","Potosí"]},{"codigo":"CH-REGIONAL","nombre":"Regional Chuquisaca - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Chuquisaca","ciudad":"Sucre","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Chuquisaca"],"alias":["Regional Chuquisaca - Caja de Salud de Caminos y R.A.","Chuquisaca","Regional Chuquisaca","Sucre","Regional Sucre"]},{"codigo":"TJ-REGIONAL","nombre":"Regional Tarija - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Tarija","ciudad":"Tarija","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Tarija"],"alias":["Regional Tarija - Caja de Salud de Caminos y R.A.","Tarija","Regional Tarija"]},{"codigo":"BN-REGIONAL","nombre":"Regional Beni - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Beni","ciudad":"Trinidad","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Beni"],"alias":["Regional Beni - Caja de Salud de Caminos y R.A.","Beni","Regional Beni","Trinidad","Regional Trinidad"]},{"codigo":"PD-REGIONAL","nombre":"Regional Pando - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Pando","ciudad":"Cobija","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Pando"],"alias":["Regional Pando - Caja de Salud de Caminos y R.A.","Pando","Regional Pando","Cobija","Regional Cobija"]},{"codigo":"LP-OFICINA-REGIONAL","nombre":"Oficina Regional La Paz - Caja de Salud de Caminos y R.A.","tipo":"oficina","departamento":"La Paz","ciudad":"La Paz","direccion":"Calle Gil Tapia Rada N° 2c","telefono":"","nivel":"","aliasFarmacia":[],"alias":["Oficina Regional La Paz - Caja de Salud de Caminos y R.A.","Oficina Regional La Paz","Oficina Regional Miraflores","Oficina Regional Zona Sur","Oficina Regional Miraflores Zona Sur","Gil Tapia Rada"]},{"codigo":"TJ-OFICINA-YACUIBA","nombre":"Oficina Yacuiba - Caja de Salud de Caminos y R.A.","tipo":"oficina","departamento":"Tarija","ciudad":"Yacuiba","direccion":"","telefono":"","nivel":"","aliasFarmacia":[],"alias":["Oficina Yacuiba - Caja de Salud de Caminos y R.A.","Yacuiba","Oficina Yacuiba","Regional Yacuiba","Yacuiba Tarija","Tarija Yacuiba"]},{"codigo":"BN-REGIONAL-RIBERALTA","nombre":"Regional Riberalta - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Beni","ciudad":"Riberalta","direccion":"","telefono":"","nivel":"","aliasFarmacia":[],"alias":["Regional Riberalta - Caja de Salud de Caminos y R.A.","Riberalta","Regional Riberalta","Riberalta Beni","Beni Riberalta"]},{"codigo":"PT-POLICONSULTORIO-UYUNI","nombre":"Policonsultorio Uyuni - Caja de Salud de Caminos y R.A.","tipo":"policonsultorio","departamento":"Potosí","ciudad":"Uyuni","direccion":"","telefono":"","nivel":"","aliasFarmacia":[],"alias":["Policonsultorio Uyuni - Caja de Salud de Caminos y R.A.","Uyuni","Policonsultorio Uyuni","Uyuni Potosi","Potosi Uyuni"]},{"codigo":"LP-POLICLINICO-EL-ALTO","nombre":"Policlínico El Alto - Caja de Salud de Caminos y R.A.","tipo":"policlinico","departamento":"La Paz","ciudad":"El Alto","direccion":"","telefono":"","nivel":"","aliasFarmacia":[],"alias":["Policlínico El Alto - Caja de Salud de Caminos y R.A.","El Alto","Policlinico El Alto","Policonsultorio El Alto","Regional El Alto"]}]'::jsonb; sede jsonb; ids integer[]; n integer;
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
DECLARE sedes jsonb := '["Oficina Nacional - Caja de Salud de Caminos y R.A.","Regional La Paz / Sopocachi - Caja de Salud de Caminos y R.A.","Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.","Regional Cochabamba - Caja de Salud de Caminos y R.A.","Regional Santa Cruz - Caja de Salud de Caminos y R.A.","Regional Oruro - Caja de Salud de Caminos y R.A.","Regional Potosí - Caja de Salud de Caminos y R.A.","Regional Chuquisaca - Caja de Salud de Caminos y R.A.","Regional Tarija - Caja de Salud de Caminos y R.A.","Regional Beni - Caja de Salud de Caminos y R.A.","Regional Pando - Caja de Salud de Caminos y R.A.","Oficina Regional La Paz - Caja de Salud de Caminos y R.A.","Oficina Yacuiba - Caja de Salud de Caminos y R.A.","Regional Riberalta - Caja de Salud de Caminos y R.A.","Policonsultorio Uyuni - Caja de Salud de Caminos y R.A.","Policlínico El Alto - Caja de Salud de Caminos y R.A."]'::jsonb;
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

DO $sedes$
DECLARE
  sedes jsonb := '[{"codigo":"LP-OFICINA-NACIONAL","nombre":"Oficina Nacional - Caja de Salud de Caminos y R.A.","tipo":"oficina","departamento":"La Paz","ciudad":"La Paz","direccion":"Calle 6 de Obrajes N° 723, Rincón Alto","telefono":"+591 2 2916539","nivel":"","aliasFarmacia":[]},{"codigo":"LP-REGIONAL-SOPOCACHI","nombre":"Regional La Paz / Sopocachi - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"La Paz","ciudad":"La Paz","direccion":"Calle Rosendo Gutiérrez N° 386, Zona Sopocachi","telefono":"+591 2 2443736","nivel":"","aliasFarmacia":["La Paz"]},{"codigo":"LP-HOSP-OBRAJES","nombre":"Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.","tipo":"hospital","departamento":"La Paz","ciudad":"La Paz","direccion":"Calle 14 esquina Av. 14 de Septiembre N° 489, Obrajes","telefono":"","nivel":"Segundo nivel","aliasFarmacia":[]},{"codigo":"CB-REGIONAL","nombre":"Regional Cochabamba - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Cochabamba","ciudad":"Cochabamba","direccion":"Calle Calancha N° 1417","telefono":"","nivel":"","aliasFarmacia":["Cochabamba"]},{"codigo":"SC-REGIONAL","nombre":"Regional Santa Cruz - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Santa Cruz","ciudad":"Santa Cruz de la Sierra","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Santa Cruz"]},{"codigo":"OR-REGIONAL","nombre":"Regional Oruro - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Oruro","ciudad":"Oruro","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Oruro"]},{"codigo":"PT-REGIONAL","nombre":"Regional Potosí - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Potosí","ciudad":"Potosí","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Potosí"]},{"codigo":"CH-REGIONAL","nombre":"Regional Chuquisaca - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Chuquisaca","ciudad":"Sucre","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Chuquisaca"]},{"codigo":"TJ-REGIONAL","nombre":"Regional Tarija - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Tarija","ciudad":"Tarija","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Tarija"]},{"codigo":"BN-REGIONAL","nombre":"Regional Beni - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Beni","ciudad":"Trinidad","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Beni"]},{"codigo":"PD-REGIONAL","nombre":"Regional Pando - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Pando","ciudad":"Cobija","direccion":"","telefono":"","nivel":"","aliasFarmacia":["Pando"]},{"codigo":"LP-OFICINA-REGIONAL","nombre":"Oficina Regional La Paz - Caja de Salud de Caminos y R.A.","tipo":"oficina","departamento":"La Paz","ciudad":"La Paz","direccion":"Calle Gil Tapia Rada N° 2c","telefono":"","nivel":"","aliasFarmacia":[]},{"codigo":"TJ-OFICINA-YACUIBA","nombre":"Oficina Yacuiba - Caja de Salud de Caminos y R.A.","tipo":"oficina","departamento":"Tarija","ciudad":"Yacuiba","direccion":"","telefono":"","nivel":"","aliasFarmacia":[]},{"codigo":"BN-REGIONAL-RIBERALTA","nombre":"Regional Riberalta - Caja de Salud de Caminos y R.A.","tipo":"regional","departamento":"Beni","ciudad":"Riberalta","direccion":"","telefono":"","nivel":"","aliasFarmacia":[]},{"codigo":"PT-POLICONSULTORIO-UYUNI","nombre":"Policonsultorio Uyuni - Caja de Salud de Caminos y R.A.","tipo":"policonsultorio","departamento":"Potosí","ciudad":"Uyuni","direccion":"","telefono":"","nivel":"","aliasFarmacia":[]},{"codigo":"LP-POLICLINICO-EL-ALTO","nombre":"Policlínico El Alto - Caja de Salud de Caminos y R.A.","tipo":"policlinico","departamento":"La Paz","ciudad":"El Alto","direccion":"","telefono":"","nivel":"","aliasFarmacia":[]}]'::jsonb;
  sede jsonb;
  establecimiento_id integer;
  departamento_id integer;
  sucursal_id integer;
  coincidencias integer;
  departamentos_elegidos integer[] := '{}';
  establecimientos_elegidos integer[] := '{}';
  sucursales_elegidas integer[] := '{}';
BEGIN
  FOR sede IN SELECT value FROM jsonb_array_elements(sedes) LOOP
    SELECT count(*), min(stb_id) INTO coincidencias, establecimiento_id
      FROM establecimientos WHERE stb_nombre = sede->>'nombre';
    IF coincidencias > 1 THEN
      RAISE EXCEPTION 'Establecimiento duplicado: %. No se aplicaron cambios.', sede->>'nombre';
    END IF;
    IF establecimiento_id IS NULL THEN
      INSERT INTO establecimientos
        (stb_nombre, stb_tipo, stb_departamento, stb_ciudad, stb_direccion,
         stb_telefono, stb_nivel, stb_ente_gestor, stb_estado)
      VALUES (sede->>'nombre', sede->>'tipo', sede->>'departamento', sede->>'ciudad',
        sede->>'direccion', sede->>'telefono', sede->>'nivel', 'Caja de Salud de Caminos y R.A.', 'activo')
      RETURNING stb_id INTO establecimiento_id;
    ELSE
      UPDATE establecimientos SET stb_tipo = sede->>'tipo', stb_departamento = sede->>'departamento',
        stb_ciudad = sede->>'ciudad',
        stb_direccion = COALESCE(NULLIF(sede->>'direccion', ''), stb_direccion),
        stb_telefono = COALESCE(NULLIF(sede->>'telefono', ''), stb_telefono),
        stb_nivel = COALESCE(NULLIF(sede->>'nivel', ''), stb_nivel),
        stb_ente_gestor = 'Caja de Salud de Caminos y R.A.', stb_estado = 'activo'
      WHERE stb_id = establecimiento_id;
    END IF;
    establecimientos_elegidos := array_append(establecimientos_elegidos, establecimiento_id);

    INSERT INTO farmadoc_departamentos (fdd_nombre, fdd_activo)
      VALUES (sede->>'departamento', true)
      ON CONFLICT (fdd_nombre) DO UPDATE SET fdd_activo = true
      RETURNING fdd_id INTO departamento_id;
    departamentos_elegidos := array_append(departamentos_elegidos, departamento_id);

    SELECT count(*), min(fds_id) INTO coincidencias, sucursal_id
      FROM farmadoc_sucursales
      WHERE fds_departamento_id = departamento_id AND
        (fds_nombre = sede->>'nombre' OR fds_nombre IN
          (SELECT jsonb_array_elements_text(sede->'aliasFarmacia')));
    IF coincidencias > 1 THEN
      RAISE EXCEPTION 'Sucursales ambiguas para %. No se aplicaron cambios.', sede->>'nombre';
    END IF;
    IF sucursal_id IS NULL THEN
      INSERT INTO farmadoc_sucursales (fds_nombre, fds_departamento_id, fds_direccion, fds_activo)
        VALUES (sede->>'nombre', departamento_id, NULLIF(sede->>'direccion', ''), true)
        RETURNING fds_id INTO sucursal_id;
    ELSE
      UPDATE farmadoc_sucursales SET fds_nombre = sede->>'nombre', fds_activo = true,
        fds_direccion = COALESCE(NULLIF(sede->>'direccion', ''), fds_direccion)
        WHERE fds_id = sucursal_id;
    END IF;
    sucursales_elegidas := array_append(sucursales_elegidas, sucursal_id);
  END LOOP;

  UPDATE establecimientos SET stb_estado = 'inactivo'
    WHERE NOT (stb_id = ANY(establecimientos_elegidos)) AND stb_estado <> 'inactivo';
  UPDATE farmadoc_sucursales SET fds_activo = false
    WHERE NOT (fds_id = ANY(sucursales_elegidas)) AND fds_activo;
  UPDATE farmadoc_departamentos SET fdd_activo = false
    WHERE NOT (fdd_id = ANY(departamentos_elegidos)) AND fdd_activo;

  IF (SELECT count(*) FROM establecimientos WHERE stb_estado = 'activo') <> 16
    OR (SELECT count(*) FROM farmadoc_sucursales WHERE fds_activo) <> 16 THEN
    RAISE EXCEPTION 'No coincide la cantidad de sedes activas. No se aplicaron cambios.';
  END IF;
END;
$sedes$;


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
