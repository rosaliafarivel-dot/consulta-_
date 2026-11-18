-- INTEGRA: CATALOGO PRINCIPAL Y DESARROLLO: TODAS LAS SEDES
-- Ejecutar completo en Query Tool, en la base destino correcta y con respaldo previo.
-- El mismo archivo sirve para principal y desarrollo, cada uno en su propia base.
-- Cambia catalogos activos. No elimina ni filtra pacientes, usuarios o movimientos.
-- No implementa sincronizacion ni aislamiento de datos entre servidores.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '60s';
SET LOCAL search_path = public, pg_catalog;
LOCK TABLE establecimientos, farmadoc_departamentos, farmadoc_sucursales IN SHARE ROW EXCLUSIVE MODE;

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

COMMIT;

-- Resultado esperado: 16 establecimientos y 16 sucursales activas.
SELECT current_database() AS base_aplicada, stb_id, stb_nombre, stb_estado
  FROM public.establecimientos WHERE stb_estado = 'activo' ORDER BY stb_nombre;
SELECT fds_id, fds_nombre, fds_activo FROM public.farmadoc_sucursales
  WHERE fds_activo ORDER BY fds_nombre;
