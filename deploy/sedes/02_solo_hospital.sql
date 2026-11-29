-- INTEGRA: CATALOGO DEL HOSPITAL DE OBRAJES
-- Ejecutar completo en Query Tool, en la base destino correcta y con respaldo previo.
-- SOLO en el servidor hospitalario. NO ejecutar en principal ni desarrollo.
-- Cambia catalogos activos. No elimina ni filtra pacientes, usuarios o movimientos.
-- No implementa sincronizacion ni aislamiento de datos entre servidores.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public, pg_catalog;
LOCK TABLE establecimientos, farmadoc_departamentos, farmadoc_sucursales IN SHARE ROW EXCLUSIVE MODE;

DO $sedes$
DECLARE
  sedes jsonb := '[{"codigo":"LP-HOSP-OBRAJES","nombre":"Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.","tipo":"hospital","departamento":"La Paz","ciudad":"La Paz","direccion":"Calle 14 esquina Av. 14 de Septiembre N° 489, Obrajes","telefono":"","nivel":"Segundo nivel","aliasFarmacia":[]}]'::jsonb;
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

  IF (SELECT count(*) FROM establecimientos WHERE stb_estado = 'activo') <> 1
    OR (SELECT count(*) FROM farmadoc_sucursales WHERE fds_activo) <> 1 THEN
    RAISE EXCEPTION 'No coincide la cantidad de sedes activas. No se aplicaron cambios.';
  END IF;
END;
$sedes$;

COMMIT;

-- Resultado esperado: 1 establecimientos y 1 sucursales activas.
SELECT current_database() AS base_aplicada, stb_id, stb_nombre, stb_estado
  FROM public.establecimientos WHERE stb_estado = 'activo' ORDER BY stb_nombre;
SELECT fds_id, fds_nombre, fds_activo FROM public.farmadoc_sucursales
  WHERE fds_activo ORDER BY fds_nombre;
