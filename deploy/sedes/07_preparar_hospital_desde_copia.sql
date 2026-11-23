-- INTEGRA: preparar la copia del HOSPITAL DE OBRAJES conservando datos.
-- Sólo hospital, con respaldo previo y backend detenido. No ejecutar en principal/Windows.
-- Clasifica la copia completa y luego limita el catálogo activo al hospital.
-- No borra los registros de otras sedes ni implementa sincronización.
-- Incluye una sola transacción: ante un error, ROLLBACK y revisar.
SELECT current_database() AS base, inet_server_addr() AS servidor;
BEGIN;
SET LOCAL lock_timeout = '10s';

-- FASE 01_principal_y_desarrollo.sql
-- INTEGRA: CATALOGO PRINCIPAL Y DESARROLLO: TODAS LAS SEDES
-- Ejecutar completo en Query Tool, en la base destino correcta y con respaldo previo.
-- El mismo archivo sirve para principal y desarrollo, cada uno en su propia base.
-- Cambia catalogos activos. No elimina ni filtra pacientes, usuarios o movimientos.
-- No implementa sincronizacion ni aislamiento de datos entre servidores.
-- Transacción exterior del paquete hospitalario.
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

-- Se confirma al finalizar todas las fases.
-- Resultado esperado: 16 establecimientos y 16 sucursales activas.
SELECT current_database() AS base_aplicada, stb_id, stb_nombre, stb_estado
  FROM public.establecimientos WHERE stb_estado = 'activo' ORDER BY stb_nombre;
SELECT fds_id, fds_nombre, fds_activo FROM public.farmadoc_sucursales
  WHERE fds_activo ORDER BY fds_nombre;


-- FASE 03_afiliados_por_sede.sql
-- INTEGRA: asignar afiliados a su sede. Principal y desarrollo, con respaldo previo.
-- Requiere 01_principal_y_desarrollo.sql actualizado (16 sedes activas).
-- Sin regional o texto no reconocido: Oficina Nacional, por indicacion del usuario.
-- Conserva asignaciones ya existentes; no elimina personas ni modifica su identidad.
-- Transacción exterior del paquete hospitalario.
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';
SET LOCAL search_path = public, pg_catalog;
-- La clasificación de registros históricos se aplica con el script de asignación,
-- después de preparar el catálogo institucional. No deducir una sede por IDs locales.
ALTER TABLE "personas" ADD COLUMN IF NOT EXISTS "per_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'personas'::regclass AND conname = 'personas_per_establecimiento_id_fkey') THEN
    ALTER TABLE "personas" ADD CONSTRAINT "personas_per_establecimiento_id_fkey"
      FOREIGN KEY ("per_establecimiento_id") REFERENCES "establecimientos"("stb_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "personas_sede_apellidos_nombres_idx"
  ON "personas"("per_establecimiento_id", "per_primer_apellido", "per_nombres");
ALTER TABLE "padron_legado" ADD COLUMN IF NOT EXISTS "pld_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'padron_legado'::regclass AND conname = 'padron_legado_pld_establecimiento_id_fkey') THEN
    ALTER TABLE "padron_legado" ADD CONSTRAINT "padron_legado_pld_establecimiento_id_fkey"
      FOREIGN KEY ("pld_establecimiento_id") REFERENCES "establecimientos"("stb_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "padron_legado_pld_establecimiento_id_idx" ON "padron_legado"("pld_establecimiento_id");

LOCK TABLE personas, afiliaciones, relaciones_familiares, padron_legado IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE equivalencias_afiliacion ON COMMIT DROP AS
  SELECT s->>'codigo' AS codigo, s->>'nombre' AS nombre, s->'claves' AS claves
  FROM jsonb_array_elements('[{"codigo":"LP-OFICINA-NACIONAL","nombre":"Oficina Nacional - Caja de Salud de Caminos y R.A.","claves":["oficinanacionalcajadesaluddecaminosyra","lpoficinanacional","oficinanacional","administracioncentral","oficinanacionaladministracioncentral","nacional","central"]},{"codigo":"LP-REGIONAL-SOPOCACHI","nombre":"Regional La Paz / Sopocachi - Caja de Salud de Caminos y R.A.","claves":["regionallapazsopocachicajadesaluddecaminosyra","lpregionalsopocachi","lapaz","regionallapaz","sopocachi","policonsultoriosopocachi","regionallapazpoliconsultoriosopocachi"]},{"codigo":"LP-HOSP-OBRAJES","nombre":"Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.","claves":["hospitaldesegundoniveldeobrajescajadesaluddecaminosyra","lphospobrajes","hospital","obrajes","hospitalobrajes","hospitaldeobrajes","hospitalcajadesaluddecaminos","hospitaldesegundoniveldeobrajes","hospitallapaz","hospitalsegundonivellapazobrajes"]},{"codigo":"CB-REGIONAL","nombre":"Regional Cochabamba - Caja de Salud de Caminos y R.A.","claves":["regionalcochabambacajadesaluddecaminosyra","cbregional","cochabamba","regionalcochabamba"]},{"codigo":"SC-REGIONAL","nombre":"Regional Santa Cruz - Caja de Salud de Caminos y R.A.","claves":["regionalsantacruzcajadesaluddecaminosyra","scregional","santacruz","regionalsantacruz","santacruzdelasierra"]},{"codigo":"OR-REGIONAL","nombre":"Regional Oruro - Caja de Salud de Caminos y R.A.","claves":["regionalorurocajadesaluddecaminosyra","orregional","oruro","regionaloruro"]},{"codigo":"PT-REGIONAL","nombre":"Regional Potosí - Caja de Salud de Caminos y R.A.","claves":["regionalpotosicajadesaluddecaminosyra","ptregional","potosi","regionalpotosi"]},{"codigo":"CH-REGIONAL","nombre":"Regional Chuquisaca - Caja de Salud de Caminos y R.A.","claves":["regionalchuquisacacajadesaluddecaminosyra","chregional","chuquisaca","regionalchuquisaca","sucre","regionalsucre"]},{"codigo":"TJ-REGIONAL","nombre":"Regional Tarija - Caja de Salud de Caminos y R.A.","claves":["regionaltarijacajadesaluddecaminosyra","tjregional","tarija","regionaltarija"]},{"codigo":"BN-REGIONAL","nombre":"Regional Beni - Caja de Salud de Caminos y R.A.","claves":["regionalbenicajadesaluddecaminosyra","bnregional","beni","regionalbeni","trinidad","regionaltrinidad"]},{"codigo":"PD-REGIONAL","nombre":"Regional Pando - Caja de Salud de Caminos y R.A.","claves":["regionalpandocajadesaluddecaminosyra","pdregional","pando","regionalpando","cobija","regionalcobija"]},{"codigo":"LP-OFICINA-REGIONAL","nombre":"Oficina Regional La Paz - Caja de Salud de Caminos y R.A.","claves":["oficinaregionallapazcajadesaluddecaminosyra","lpoficinaregional","oficinaregionallapaz","oficinaregionalmiraflores","oficinaregionalzonasur","oficinaregionalmirafloreszonasur","giltapiarada"]},{"codigo":"TJ-OFICINA-YACUIBA","nombre":"Oficina Yacuiba - Caja de Salud de Caminos y R.A.","claves":["oficinayacuibacajadesaluddecaminosyra","tjoficinayacuiba","yacuiba","oficinayacuiba","regionalyacuiba","yacuibatarija","tarijayacuiba"]},{"codigo":"BN-REGIONAL-RIBERALTA","nombre":"Regional Riberalta - Caja de Salud de Caminos y R.A.","claves":["regionalriberaltacajadesaluddecaminosyra","bnregionalriberalta","riberalta","regionalriberalta","riberaltabeni","beniriberalta"]},{"codigo":"PT-POLICONSULTORIO-UYUNI","nombre":"Policonsultorio Uyuni - Caja de Salud de Caminos y R.A.","claves":["policonsultoriouyunicajadesaluddecaminosyra","ptpoliconsultoriouyuni","uyuni","policonsultoriouyuni","uyunipotosi","potosiuyuni"]},{"codigo":"LP-POLICLINICO-EL-ALTO","nombre":"Policlínico El Alto - Caja de Salud de Caminos y R.A.","claves":["policlinicoelaltocajadesaluddecaminosyra","lppoliclinicoelalto","elalto","policlinicoelalto","policonsultorioelalto","regionalelalto"]}]'::jsonb) s;

DO $verificar$ BEGIN
  IF EXISTS (SELECT 1 FROM equivalencias_afiliacion e WHERE
    (SELECT count(*) FROM establecimientos s WHERE s.stb_nombre = e.nombre AND s.stb_estado = 'activo') <> 1) THEN
    RAISE EXCEPTION 'Prepare primero las 16 sedes con 01_principal_y_desarrollo.sql. Este archivo no se aplica al perfil hospitalario.';
  END IF;
END $verificar$;

CREATE TEMP TABLE asignaciones_afiliacion ON COMMIT DROP AS
WITH base AS (
  SELECT p.per_id, a.afl_regional AS regional,
    regexp_replace(translate(lower(COALESCE(a.afl_regional, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') AS clave
  FROM personas p
  LEFT JOIN LATERAL (SELECT afl_regional FROM afiliaciones a WHERE a.afl_persona_id = p.per_id
    AND NULLIF(btrim(a.afl_regional), '') IS NOT NULL
    ORDER BY (a.afl_fecha_fin IS NULL) DESC, a.afl_fecha_inicio DESC, a.afl_id DESC LIMIT 1) a ON true
  WHERE p.per_establecimiento_id IS NULL
)
SELECT b.per_id, b.regional, COALESCE(s.stb_id, nacional.stb_id) AS sede_id,
  CASE WHEN s.stb_id IS NOT NULL THEN 'regional_reconocida'
    WHEN b.clave = '' THEN 'sin_regional_oficina_nacional'
    ELSE 'texto_no_reconocido_oficina_nacional' END AS criterio
FROM base b
LEFT JOIN equivalencias_afiliacion e ON e.claves ? b.clave
LEFT JOIN establecimientos s ON s.stb_nombre = e.nombre AND s.stb_estado = 'activo'
CROSS JOIN establecimientos nacional
WHERE nacional.stb_nombre = 'Oficina Nacional - Caja de Salud de Caminos y R.A.' AND nacional.stb_estado = 'activo';

-- Beneficiarios sin una regional reconocida heredan la sede de su titular vigente.
WITH titulares AS (
  SELECT r.rlf_beneficiario_persona_id AS beneficiario_id,
    min(COALESCE(p.per_establecimiento_id, a.sede_id)) AS sede_id
  FROM relaciones_familiares r JOIN personas p ON p.per_id = r.rlf_titular_persona_id
  LEFT JOIN asignaciones_afiliacion a ON a.per_id = p.per_id
  WHERE r.rlf_fecha_fin IS NULL
  GROUP BY r.rlf_beneficiario_persona_id
  HAVING count(DISTINCT COALESCE(p.per_establecimiento_id, a.sede_id)) = 1
)
UPDATE asignaciones_afiliacion a SET sede_id = t.sede_id, criterio = 'sede_del_titular'
FROM titulares t WHERE a.per_id = t.beneficiario_id AND a.criterio <> 'regional_reconocida';

INSERT INTO auditoria_afiliacion
  (ada_usuario, ada_operacion, ada_entidad, ada_entidad_id, ada_campo, ada_valor_nuevo, ada_motivo)
SELECT 'migracion_sedes', 'ASIGNACION_SEDE', 'persona', per_id, 'establecimientoId', sede_id::text, criterio
  FROM asignaciones_afiliacion;
UPDATE personas p SET per_establecimiento_id = a.sede_id
  FROM asignaciones_afiliacion a WHERE a.per_id = p.per_id AND p.per_establecimiento_id IS NULL;
UPDATE padron_legado l SET pld_establecimiento_id = p.per_establecimiento_id
  FROM personas p WHERE p.per_id = l.pld_persona_id AND l.pld_establecimiento_id IS NULL;
UPDATE padron_legado SET pld_establecimiento_id =
  (SELECT stb_id FROM establecimientos WHERE stb_nombre = 'Oficina Nacional - Caja de Salud de Caminos y R.A.' AND stb_estado = 'activo')
  WHERE pld_establecimiento_id IS NULL;

-- Resumen y textos no reconocidos para que el operador pueda revisarlos.
SELECT criterio, count(*) AS asignados FROM asignaciones_afiliacion GROUP BY criterio ORDER BY criterio;
SELECT regional AS texto_no_reconocido, count(*) AS asignados_a_oficina_nacional
  FROM asignaciones_afiliacion WHERE criterio = 'texto_no_reconocido_oficina_nacional' GROUP BY regional ORDER BY regional;
SELECT count(*) AS relaciones_entre_sedes_a_revisar FROM relaciones_familiares r
  JOIN personas t ON t.per_id = r.rlf_titular_persona_id JOIN personas b ON b.per_id = r.rlf_beneficiario_persona_id
  WHERE r.rlf_fecha_fin IS NULL AND t.per_establecimiento_id <> b.per_establecimiento_id;
-- Se confirma al finalizar todas las fases.
SELECT s.stb_nombre AS sede, count(*) AS personas FROM personas p
  JOIN establecimientos s ON s.stb_id = p.per_establecimiento_id GROUP BY s.stb_nombre ORDER BY s.stb_nombre;


-- FASE 04_sedes_todos_modulos.sql
-- INTEGRA: estructura y clasificación de datos operativos de TODOS los módulos.
-- Principal/desarrollo. Respaldar y detener backend. Requiere 01 y 03 aplicados.
-- No borra registros ni modifica sus identidades; conserva sedeId ya asignada.
-- Transacción exterior del paquete hospitalario.
SET LOCAL search_path = public, pg_catalog;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '10min';
DO $$ BEGIN
 IF (SELECT count(*) FROM personas WHERE per_establecimiento_id IS NULL) > 0 THEN
  RAISE EXCEPTION 'Clasifique primero los afiliados con 03_afiliados_por_sede.sql';
 END IF;
END $$;
-- Estructura de aislamiento operativo por sede. Clasificación histórica en 04_sedes_todos_modulos.sql.
ALTER TABLE "consultorios" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"consultorios"'::regclass AND conname = 'sede_consultorios_fk') THEN
    ALTER TABLE "consultorios" ADD CONSTRAINT "sede_consultorios_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_consultorios_idx" ON "consultorios"("sede_establecimiento_id");

ALTER TABLE "medicos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"medicos"'::regclass AND conname = 'sede_medicos_fk') THEN
    ALTER TABLE "medicos" ADD CONSTRAINT "sede_medicos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_medicos_idx" ON "medicos"("sede_establecimiento_id");

ALTER TABLE "enfermeras" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeras"'::regclass AND conname = 'sede_enfermeras_fk') THEN
    ALTER TABLE "enfermeras" ADD CONSTRAINT "sede_enfermeras_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeras_idx" ON "enfermeras"("sede_establecimiento_id");

ALTER TABLE "almacenes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"almacenes"'::regclass AND conname = 'sede_almacenes_fk') THEN
    ALTER TABLE "almacenes" ADD CONSTRAINT "sede_almacenes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_almacenes_idx" ON "almacenes"("sede_establecimiento_id");

ALTER TABLE "planillas_cotizacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"planillas_cotizacion"'::regclass AND conname = 'sede_planillas_cotizacion_fk') THEN
    ALTER TABLE "planillas_cotizacion" ADD CONSTRAINT "sede_planillas_cotizacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_planillas_cotizacion_idx" ON "planillas_cotizacion"("sede_establecimiento_id");

ALTER TABLE "detalles_planilla_cotizacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"detalles_planilla_cotizacion"'::regclass AND conname = 'sede_detalles_planilla_cotizacion_fk') THEN
    ALTER TABLE "detalles_planilla_cotizacion" ADD CONSTRAINT "sede_detalles_planilla_cotizacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_detalles_planilla_cotizacion_idx" ON "detalles_planilla_cotizacion"("sede_establecimiento_id");

ALTER TABLE "personas_fotos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"personas_fotos"'::regclass AND conname = 'sede_personas_fotos_fk') THEN
    ALTER TABLE "personas_fotos" ADD CONSTRAINT "sede_personas_fotos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_personas_fotos_idx" ON "personas_fotos"("sede_establecimiento_id");

ALTER TABLE "afiliaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"afiliaciones"'::regclass AND conname = 'sede_afiliaciones_fk') THEN
    ALTER TABLE "afiliaciones" ADD CONSTRAINT "sede_afiliaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_afiliaciones_idx" ON "afiliaciones"("sede_establecimiento_id");

ALTER TABLE "relaciones_familiares" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"relaciones_familiares"'::regclass AND conname = 'sede_relaciones_familiares_fk') THEN
    ALTER TABLE "relaciones_familiares" ADD CONSTRAINT "sede_relaciones_familiares_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_relaciones_familiares_idx" ON "relaciones_familiares"("sede_establecimiento_id");

ALTER TABLE "documentos_respaldo" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"documentos_respaldo"'::regclass AND conname = 'sede_documentos_respaldo_fk') THEN
    ALTER TABLE "documentos_respaldo" ADD CONSTRAINT "sede_documentos_respaldo_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_documentos_respaldo_idx" ON "documentos_respaldo"("sede_establecimiento_id");

ALTER TABLE "bajas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"bajas"'::regclass AND conname = 'sede_bajas_fk') THEN
    ALTER TABLE "bajas" ADD CONSTRAINT "sede_bajas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_bajas_idx" ON "bajas"("sede_establecimiento_id");

ALTER TABLE "validaciones_identidad" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"validaciones_identidad"'::regclass AND conname = 'sede_validaciones_identidad_fk') THEN
    ALTER TABLE "validaciones_identidad" ADD CONSTRAINT "sede_validaciones_identidad_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_validaciones_identidad_idx" ON "validaciones_identidad"("sede_establecimiento_id");

ALTER TABLE "auditoria_afiliacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"auditoria_afiliacion"'::regclass AND conname = 'sede_auditoria_afiliacion_fk') THEN
    ALTER TABLE "auditoria_afiliacion" ADD CONSTRAINT "sede_auditoria_afiliacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_auditoria_afiliacion_idx" ON "auditoria_afiliacion"("sede_establecimiento_id");

ALTER TABLE "reservas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"reservas"'::regclass AND conname = 'sede_reservas_fk') THEN
    ALTER TABLE "reservas" ADD CONSTRAINT "sede_reservas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_reservas_idx" ON "reservas"("sede_establecimiento_id");

ALTER TABLE "ausencias" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ausencias"'::regclass AND conname = 'sede_ausencias_fk') THEN
    ALTER TABLE "ausencias" ADD CONSTRAINT "sede_ausencias_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ausencias_idx" ON "ausencias"("sede_establecimiento_id");

ALTER TABLE "planificaciones_medicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"planificaciones_medicas"'::regclass AND conname = 'sede_planificaciones_medicas_fk') THEN
    ALTER TABLE "planificaciones_medicas" ADD CONSTRAINT "sede_planificaciones_medicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_planificaciones_medicas_idx" ON "planificaciones_medicas"("sede_establecimiento_id");

ALTER TABLE "interconsultas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"interconsultas"'::regclass AND conname = 'sede_interconsultas_fk') THEN
    ALTER TABLE "interconsultas" ADD CONSTRAINT "sede_interconsultas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_interconsultas_idx" ON "interconsultas"("sede_establecimiento_id");

ALTER TABLE "prescripciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"prescripciones"'::regclass AND conname = 'sede_prescripciones_fk') THEN
    ALTER TABLE "prescripciones" ADD CONSTRAINT "sede_prescripciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_prescripciones_idx" ON "prescripciones"("sede_establecimiento_id");

ALTER TABLE "prescripcion_items" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"prescripcion_items"'::regclass AND conname = 'sede_prescripcion_items_fk') THEN
    ALTER TABLE "prescripcion_items" ADD CONSTRAINT "sede_prescripcion_items_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_prescripcion_items_idx" ON "prescripcion_items"("sede_establecimiento_id");

ALTER TABLE "inventarios" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"inventarios"'::regclass AND conname = 'sede_inventarios_fk') THEN
    ALTER TABLE "inventarios" ADD CONSTRAINT "sede_inventarios_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_inventarios_idx" ON "inventarios"("sede_establecimiento_id");

ALTER TABLE "reacciones_adversas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"reacciones_adversas"'::regclass AND conname = 'sede_reacciones_adversas_fk') THEN
    ALTER TABLE "reacciones_adversas" ADD CONSTRAINT "sede_reacciones_adversas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_reacciones_adversas_idx" ON "reacciones_adversas"("sede_establecimiento_id");

ALTER TABLE "ingresos_cabecera" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ingresos_cabecera"'::regclass AND conname = 'sede_ingresos_cabecera_fk') THEN
    ALTER TABLE "ingresos_cabecera" ADD CONSTRAINT "sede_ingresos_cabecera_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ingresos_cabecera_idx" ON "ingresos_cabecera"("sede_establecimiento_id");

ALTER TABLE "ingresos_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ingresos_detalle"'::regclass AND conname = 'sede_ingresos_detalle_fk') THEN
    ALTER TABLE "ingresos_detalle" ADD CONSTRAINT "sede_ingresos_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ingresos_detalle_idx" ON "ingresos_detalle"("sede_establecimiento_id");

ALTER TABLE "remisiones_cabecera" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"remisiones_cabecera"'::regclass AND conname = 'sede_remisiones_cabecera_fk') THEN
    ALTER TABLE "remisiones_cabecera" ADD CONSTRAINT "sede_remisiones_cabecera_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_remisiones_cabecera_idx" ON "remisiones_cabecera"("sede_establecimiento_id");

ALTER TABLE "remisiones_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"remisiones_detalle"'::regclass AND conname = 'sede_remisiones_detalle_fk') THEN
    ALTER TABLE "remisiones_detalle" ADD CONSTRAINT "sede_remisiones_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_remisiones_detalle_idx" ON "remisiones_detalle"("sede_establecimiento_id");

ALTER TABLE "camas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"camas"'::regclass AND conname = 'sede_camas_fk') THEN
    ALTER TABLE "camas" ADD CONSTRAINT "sede_camas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_camas_idx" ON "camas"("sede_establecimiento_id");

ALTER TABLE "quirofanos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"quirofanos"'::regclass AND conname = 'sede_quirofanos_fk') THEN
    ALTER TABLE "quirofanos" ADD CONSTRAINT "sede_quirofanos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_quirofanos_idx" ON "quirofanos"("sede_establecimiento_id");

ALTER TABLE "equipos_imagen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"equipos_imagen"'::regclass AND conname = 'sede_equipos_imagen_fk') THEN
    ALTER TABLE "equipos_imagen" ADD CONSTRAINT "sede_equipos_imagen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_equipos_imagen_idx" ON "equipos_imagen"("sede_establecimiento_id");

ALTER TABLE "equipos_lab" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"equipos_lab"'::regclass AND conname = 'sede_equipos_lab_fk') THEN
    ALTER TABLE "equipos_lab" ADD CONSTRAINT "sede_equipos_lab_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_equipos_lab_idx" ON "equipos_lab"("sede_establecimiento_id");

ALTER TABLE "camas_uti" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"camas_uti"'::regclass AND conname = 'sede_camas_uti_fk') THEN
    ALTER TABLE "camas_uti" ADD CONSTRAINT "sede_camas_uti_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_camas_uti_idx" ON "camas_uti"("sede_establecimiento_id");

ALTER TABLE "equipos_uti" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"equipos_uti"'::regclass AND conname = 'sede_equipos_uti_fk') THEN
    ALTER TABLE "equipos_uti" ADD CONSTRAINT "sede_equipos_uti_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_equipos_uti_idx" ON "equipos_uti"("sede_establecimiento_id");

ALTER TABLE "monitoreo_uti" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"monitoreo_uti"'::regclass AND conname = 'sede_monitoreo_uti_fk') THEN
    ALTER TABLE "monitoreo_uti" ADD CONSTRAINT "sede_monitoreo_uti_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_monitoreo_uti_idx" ON "monitoreo_uti"("sede_establecimiento_id");

ALTER TABLE "programacion_quirurgica" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"programacion_quirurgica"'::regclass AND conname = 'sede_programacion_quirurgica_fk') THEN
    ALTER TABLE "programacion_quirurgica" ADD CONSTRAINT "sede_programacion_quirurgica_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_programacion_quirurgica_idx" ON "programacion_quirurgica"("sede_establecimiento_id");

ALTER TABLE "checklist_preoperatorio" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"checklist_preoperatorio"'::regclass AND conname = 'sede_checklist_preoperatorio_fk') THEN
    ALTER TABLE "checklist_preoperatorio" ADD CONSTRAINT "sede_checklist_preoperatorio_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_checklist_preoperatorio_idx" ON "checklist_preoperatorio"("sede_establecimiento_id");

ALTER TABLE "postoperatorio" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"postoperatorio"'::regclass AND conname = 'sede_postoperatorio_fk') THEN
    ALTER TABLE "postoperatorio" ADD CONSTRAINT "sede_postoperatorio_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_postoperatorio_idx" ON "postoperatorio"("sede_establecimiento_id");

ALTER TABLE "pacientes_internados" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"pacientes_internados"'::regclass AND conname = 'sede_pacientes_internados_fk') THEN
    ALTER TABLE "pacientes_internados" ADD CONSTRAINT "sede_pacientes_internados_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_pacientes_internados_idx" ON "pacientes_internados"("sede_establecimiento_id");

ALTER TABLE "movimientos_censo_enfermeria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"movimientos_censo_enfermeria"'::regclass AND conname = 'sede_movimientos_censo_enfermeria_fk') THEN
    ALTER TABLE "movimientos_censo_enfermeria" ADD CONSTRAINT "sede_movimientos_censo_enfermeria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_movimientos_censo_enfermeria_idx" ON "movimientos_censo_enfermeria"("sede_establecimiento_id");

ALTER TABLE "cierres_censo_enfermeria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"cierres_censo_enfermeria"'::regclass AND conname = 'sede_cierres_censo_enfermeria_fk') THEN
    ALTER TABLE "cierres_censo_enfermeria" ADD CONSTRAINT "sede_cierres_censo_enfermeria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_cierres_censo_enfermeria_idx" ON "cierres_censo_enfermeria"("sede_establecimiento_id");

ALTER TABLE "evoluciones_medicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"evoluciones_medicas"'::regclass AND conname = 'sede_evoluciones_medicas_fk') THEN
    ALTER TABLE "evoluciones_medicas" ADD CONSTRAINT "sede_evoluciones_medicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_evoluciones_medicas_idx" ON "evoluciones_medicas"("sede_establecimiento_id");

ALTER TABLE "asignaciones_dieta" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"asignaciones_dieta"'::regclass AND conname = 'sede_asignaciones_dieta_fk') THEN
    ALTER TABLE "asignaciones_dieta" ADD CONSTRAINT "sede_asignaciones_dieta_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_asignaciones_dieta_idx" ON "asignaciones_dieta"("sede_establecimiento_id");

ALTER TABLE "kardex_pacientes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"kardex_pacientes"'::regclass AND conname = 'sede_kardex_pacientes_fk') THEN
    ALTER TABLE "kardex_pacientes" ADD CONSTRAINT "sede_kardex_pacientes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_kardex_pacientes_idx" ON "kardex_pacientes"("sede_establecimiento_id");

ALTER TABLE "solicitudes_alta" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"solicitudes_alta"'::regclass AND conname = 'sede_solicitudes_alta_fk') THEN
    ALTER TABLE "solicitudes_alta" ADD CONSTRAINT "sede_solicitudes_alta_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_solicitudes_alta_idx" ON "solicitudes_alta"("sede_establecimiento_id");

ALTER TABLE "triaje" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"triaje"'::regclass AND conname = 'sede_triaje_fk') THEN
    ALTER TABLE "triaje" ADD CONSTRAINT "sede_triaje_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_triaje_idx" ON "triaje"("sede_establecimiento_id");

ALTER TABLE "pacientes_observacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"pacientes_observacion"'::regclass AND conname = 'sede_pacientes_observacion_fk') THEN
    ALTER TABLE "pacientes_observacion" ADD CONSTRAINT "sede_pacientes_observacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_pacientes_observacion_idx" ON "pacientes_observacion"("sede_establecimiento_id");

ALTER TABLE "recursos_emergencia" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"recursos_emergencia"'::regclass AND conname = 'sede_recursos_emergencia_fk') THEN
    ALTER TABLE "recursos_emergencia" ADD CONSTRAINT "sede_recursos_emergencia_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_recursos_emergencia_idx" ON "recursos_emergencia"("sede_establecimiento_id");

ALTER TABLE "solicitudes_lab" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"solicitudes_lab"'::regclass AND conname = 'sede_solicitudes_lab_fk') THEN
    ALTER TABLE "solicitudes_lab" ADD CONSTRAINT "sede_solicitudes_lab_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_solicitudes_lab_idx" ON "solicitudes_lab"("sede_establecimiento_id");

ALTER TABLE "muestras_lab" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"muestras_lab"'::regclass AND conname = 'sede_muestras_lab_fk') THEN
    ALTER TABLE "muestras_lab" ADD CONSTRAINT "sede_muestras_lab_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_muestras_lab_idx" ON "muestras_lab"("sede_establecimiento_id");

ALTER TABLE "resultados_lab" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"resultados_lab"'::regclass AND conname = 'sede_resultados_lab_fk') THEN
    ALTER TABLE "resultados_lab" ADD CONSTRAINT "sede_resultados_lab_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_resultados_lab_idx" ON "resultados_lab"("sede_establecimiento_id");

ALTER TABLE "solicitudes_imagen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"solicitudes_imagen"'::regclass AND conname = 'sede_solicitudes_imagen_fk') THEN
    ALTER TABLE "solicitudes_imagen" ADD CONSTRAINT "sede_solicitudes_imagen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_solicitudes_imagen_idx" ON "solicitudes_imagen"("sede_establecimiento_id");

ALTER TABLE "estudios_dicom" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"estudios_dicom"'::regclass AND conname = 'sede_estudios_dicom_fk') THEN
    ALTER TABLE "estudios_dicom" ADD CONSTRAINT "sede_estudios_dicom_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_estudios_dicom_idx" ON "estudios_dicom"("sede_establecimiento_id");

ALTER TABLE "instancias_dicom" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"instancias_dicom"'::regclass AND conname = 'sede_instancias_dicom_fk') THEN
    ALTER TABLE "instancias_dicom" ADD CONSTRAINT "sede_instancias_dicom_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_instancias_dicom_idx" ON "instancias_dicom"("sede_establecimiento_id");

ALTER TABLE "eventos_dicom" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"eventos_dicom"'::regclass AND conname = 'sede_eventos_dicom_fk') THEN
    ALTER TABLE "eventos_dicom" ADD CONSTRAINT "sede_eventos_dicom_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_eventos_dicom_idx" ON "eventos_dicom"("sede_establecimiento_id");

ALTER TABLE "programacion_imagen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"programacion_imagen"'::regclass AND conname = 'sede_programacion_imagen_fk') THEN
    ALTER TABLE "programacion_imagen" ADD CONSTRAINT "sede_programacion_imagen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_programacion_imagen_idx" ON "programacion_imagen"("sede_establecimiento_id");

ALTER TABLE "informes_imagen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"informes_imagen"'::regclass AND conname = 'sede_informes_imagen_fk') THEN
    ALTER TABLE "informes_imagen" ADD CONSTRAINT "sede_informes_imagen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_informes_imagen_idx" ON "informes_imagen"("sede_establecimiento_id");

ALTER TABLE "eventos_trazabilidad" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"eventos_trazabilidad"'::regclass AND conname = 'sede_eventos_trazabilidad_fk') THEN
    ALTER TABLE "eventos_trazabilidad" ADD CONSTRAINT "sede_eventos_trazabilidad_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_eventos_trazabilidad_idx" ON "eventos_trazabilidad"("sede_establecimiento_id");

ALTER TABLE "indicadores_asuss" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"indicadores_asuss"'::regclass AND conname = 'sede_indicadores_asuss_fk') THEN
    ALTER TABLE "indicadores_asuss" ADD CONSTRAINT "sede_indicadores_asuss_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_indicadores_asuss_idx" ON "indicadores_asuss"("sede_establecimiento_id");

ALTER TABLE "eventos_auditoria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"eventos_auditoria"'::regclass AND conname = 'sede_eventos_auditoria_fk') THEN
    ALTER TABLE "eventos_auditoria" ADD CONSTRAINT "sede_eventos_auditoria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_eventos_auditoria_idx" ON "eventos_auditoria"("sede_establecimiento_id");

ALTER TABLE "reportes_asuss" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"reportes_asuss"'::regclass AND conname = 'sede_reportes_asuss_fk') THEN
    ALTER TABLE "reportes_asuss" ADD CONSTRAINT "sede_reportes_asuss_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_reportes_asuss_idx" ON "reportes_asuss"("sede_establecimiento_id");

ALTER TABLE "archivos_adjuntos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"archivos_adjuntos"'::regclass AND conname = 'sede_archivos_adjuntos_fk') THEN
    ALTER TABLE "archivos_adjuntos" ADD CONSTRAINT "sede_archivos_adjuntos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_archivos_adjuntos_idx" ON "archivos_adjuntos"("sede_establecimiento_id");

ALTER TABLE "ambulancias" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ambulancias"'::regclass AND conname = 'sede_ambulancias_fk') THEN
    ALTER TABLE "ambulancias" ADD CONSTRAINT "sede_ambulancias_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ambulancias_idx" ON "ambulancias"("sede_establecimiento_id");

ALTER TABLE "servicios_ambulancia" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"servicios_ambulancia"'::regclass AND conname = 'sede_servicios_ambulancia_fk') THEN
    ALTER TABLE "servicios_ambulancia" ADD CONSTRAINT "sede_servicios_ambulancia_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_servicios_ambulancia_idx" ON "servicios_ambulancia"("sede_establecimiento_id");

ALTER TABLE "personal_ambulancia" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"personal_ambulancia"'::regclass AND conname = 'sede_personal_ambulancia_fk') THEN
    ALTER TABLE "personal_ambulancia" ADD CONSTRAINT "sede_personal_ambulancia_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_personal_ambulancia_idx" ON "personal_ambulancia"("sede_establecimiento_id");

ALTER TABLE "ambulancia_programacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ambulancia_programacion"'::regclass AND conname = 'sede_ambulancia_programacion_fk') THEN
    ALTER TABLE "ambulancia_programacion" ADD CONSTRAINT "sede_ambulancia_programacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ambulancia_programacion_idx" ON "ambulancia_programacion"("sede_establecimiento_id");

ALTER TABLE "vehiculos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"vehiculos"'::regclass AND conname = 'sede_vehiculos_fk') THEN
    ALTER TABLE "vehiculos" ADD CONSTRAINT "sede_vehiculos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_vehiculos_idx" ON "vehiculos"("sede_establecimiento_id");

ALTER TABLE "conductores" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"conductores"'::regclass AND conname = 'sede_conductores_fk') THEN
    ALTER TABLE "conductores" ADD CONSTRAINT "sede_conductores_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_conductores_idx" ON "conductores"("sede_establecimiento_id");

ALTER TABLE "asignaciones_vehiculo" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"asignaciones_vehiculo"'::regclass AND conname = 'sede_asignaciones_vehiculo_fk') THEN
    ALTER TABLE "asignaciones_vehiculo" ADD CONSTRAINT "sede_asignaciones_vehiculo_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_asignaciones_vehiculo_idx" ON "asignaciones_vehiculo"("sede_establecimiento_id");

ALTER TABLE "salidas_vehiculo" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"salidas_vehiculo"'::regclass AND conname = 'sede_salidas_vehiculo_fk') THEN
    ALTER TABLE "salidas_vehiculo" ADD CONSTRAINT "sede_salidas_vehiculo_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_salidas_vehiculo_idx" ON "salidas_vehiculo"("sede_establecimiento_id");

ALTER TABLE "entradas_vehiculo" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"entradas_vehiculo"'::regclass AND conname = 'sede_entradas_vehiculo_fk') THEN
    ALTER TABLE "entradas_vehiculo" ADD CONSTRAINT "sede_entradas_vehiculo_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_entradas_vehiculo_idx" ON "entradas_vehiculo"("sede_establecimiento_id");

ALTER TABLE "talleres" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"talleres"'::regclass AND conname = 'sede_talleres_fk') THEN
    ALTER TABLE "talleres" ADD CONSTRAINT "sede_talleres_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_talleres_idx" ON "talleres"("sede_establecimiento_id");

ALTER TABLE "repuestos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"repuestos"'::regclass AND conname = 'sede_repuestos_fk') THEN
    ALTER TABLE "repuestos" ADD CONSTRAINT "sede_repuestos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_repuestos_idx" ON "repuestos"("sede_establecimiento_id");

ALTER TABLE "mantenimientos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"mantenimientos"'::regclass AND conname = 'sede_mantenimientos_fk') THEN
    ALTER TABLE "mantenimientos" ADD CONSTRAINT "sede_mantenimientos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_mantenimientos_idx" ON "mantenimientos"("sede_establecimiento_id");

ALTER TABLE "mantenimiento_repuestos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"mantenimiento_repuestos"'::regclass AND conname = 'sede_mantenimiento_repuestos_fk') THEN
    ALTER TABLE "mantenimiento_repuestos" ADD CONSTRAINT "sede_mantenimiento_repuestos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_mantenimiento_repuestos_idx" ON "mantenimiento_repuestos"("sede_establecimiento_id");

ALTER TABLE "hl7_mensajes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"hl7_mensajes"'::regclass AND conname = 'sede_hl7_mensajes_fk') THEN
    ALTER TABLE "hl7_mensajes" ADD CONSTRAINT "sede_hl7_mensajes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_hl7_mensajes_idx" ON "hl7_mensajes"("sede_establecimiento_id");

ALTER TABLE "casos_sociales" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"casos_sociales"'::regclass AND conname = 'sede_casos_sociales_fk') THEN
    ALTER TABLE "casos_sociales" ADD CONSTRAINT "sede_casos_sociales_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_casos_sociales_idx" ON "casos_sociales"("sede_establecimiento_id");

ALTER TABLE "caso_social_seguimientos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caso_social_seguimientos"'::regclass AND conname = 'sede_caso_social_seguimientos_fk') THEN
    ALTER TABLE "caso_social_seguimientos" ADD CONSTRAINT "sede_caso_social_seguimientos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caso_social_seguimientos_idx" ON "caso_social_seguimientos"("sede_establecimiento_id");

ALTER TABLE "caso_social_derivaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caso_social_derivaciones"'::regclass AND conname = 'sede_caso_social_derivaciones_fk') THEN
    ALTER TABLE "caso_social_derivaciones" ADD CONSTRAINT "sede_caso_social_derivaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caso_social_derivaciones_idx" ON "caso_social_derivaciones"("sede_establecimiento_id");

ALTER TABLE "consentimientos_acceso" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"consentimientos_acceso"'::regclass AND conname = 'sede_consentimientos_acceso_fk') THEN
    ALTER TABLE "consentimientos_acceso" ADD CONSTRAINT "sede_consentimientos_acceso_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_consentimientos_acceso_idx" ON "consentimientos_acceso"("sede_establecimiento_id");

ALTER TABLE "notas_consulta" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"notas_consulta"'::regclass AND conname = 'sede_notas_consulta_fk') THEN
    ALTER TABLE "notas_consulta" ADD CONSTRAINT "sede_notas_consulta_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_notas_consulta_idx" ON "notas_consulta"("sede_establecimiento_id");

ALTER TABLE "aplicaciones_vacuna" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"aplicaciones_vacuna"'::regclass AND conname = 'sede_aplicaciones_vacuna_fk') THEN
    ALTER TABLE "aplicaciones_vacuna" ADD CONSTRAINT "sede_aplicaciones_vacuna_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_aplicaciones_vacuna_idx" ON "aplicaciones_vacuna"("sede_establecimiento_id");

ALTER TABLE "consultas_odontologicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"consultas_odontologicas"'::regclass AND conname = 'sede_consultas_odontologicas_fk') THEN
    ALTER TABLE "consultas_odontologicas" ADD CONSTRAINT "sede_consultas_odontologicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_consultas_odontologicas_idx" ON "consultas_odontologicas"("sede_establecimiento_id");

ALTER TABLE "donantes_sangre" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"donantes_sangre"'::regclass AND conname = 'sede_donantes_sangre_fk') THEN
    ALTER TABLE "donantes_sangre" ADD CONSTRAINT "sede_donantes_sangre_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_donantes_sangre_idx" ON "donantes_sangre"("sede_establecimiento_id");

ALTER TABLE "unidades_sangre" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"unidades_sangre"'::regclass AND conname = 'sede_unidades_sangre_fk') THEN
    ALTER TABLE "unidades_sangre" ADD CONSTRAINT "sede_unidades_sangre_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_unidades_sangre_idx" ON "unidades_sangre"("sede_establecimiento_id");

ALTER TABLE "solicitudes_transfusion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"solicitudes_transfusion"'::regclass AND conname = 'sede_solicitudes_transfusion_fk') THEN
    ALTER TABLE "solicitudes_transfusion" ADD CONSTRAINT "sede_solicitudes_transfusion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_solicitudes_transfusion_idx" ON "solicitudes_transfusion"("sede_establecimiento_id");

ALTER TABLE "notificaciones_epidemiologicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"notificaciones_epidemiologicas"'::regclass AND conname = 'sede_notificaciones_epidemiologicas_fk') THEN
    ALTER TABLE "notificaciones_epidemiologicas" ADD CONSTRAINT "sede_notificaciones_epidemiologicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_notificaciones_epidemiologicas_idx" ON "notificaciones_epidemiologicas"("sede_establecimiento_id");

ALTER TABLE "consentimientos_procedimiento" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"consentimientos_procedimiento"'::regclass AND conname = 'sede_consentimientos_procedimiento_fk') THEN
    ALTER TABLE "consentimientos_procedimiento" ADD CONSTRAINT "sede_consentimientos_procedimiento_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_consentimientos_procedimiento_idx" ON "consentimientos_procedimiento"("sede_establecimiento_id");

ALTER TABLE "fichas_ginecologicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"fichas_ginecologicas"'::regclass AND conname = 'sede_fichas_ginecologicas_fk') THEN
    ALTER TABLE "fichas_ginecologicas" ADD CONSTRAINT "sede_fichas_ginecologicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_fichas_ginecologicas_idx" ON "fichas_ginecologicas"("sede_establecimiento_id");

ALTER TABLE "fichas_obstetricas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"fichas_obstetricas"'::regclass AND conname = 'sede_fichas_obstetricas_fk') THEN
    ALTER TABLE "fichas_obstetricas" ADD CONSTRAINT "sede_fichas_obstetricas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_fichas_obstetricas_idx" ON "fichas_obstetricas"("sede_establecimiento_id");

ALTER TABLE "fichas_pediatricas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"fichas_pediatricas"'::regclass AND conname = 'sede_fichas_pediatricas_fk') THEN
    ALTER TABLE "fichas_pediatricas" ADD CONSTRAINT "sede_fichas_pediatricas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_fichas_pediatricas_idx" ON "fichas_pediatricas"("sede_establecimiento_id");

ALTER TABLE "fichas_oftalmologicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"fichas_oftalmologicas"'::regclass AND conname = 'sede_fichas_oftalmologicas_fk') THEN
    ALTER TABLE "fichas_oftalmologicas" ADD CONSTRAINT "sede_fichas_oftalmologicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_fichas_oftalmologicas_idx" ON "fichas_oftalmologicas"("sede_establecimiento_id");

ALTER TABLE "lotes_almacen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"lotes_almacen"'::regclass AND conname = 'sede_lotes_almacen_fk') THEN
    ALTER TABLE "lotes_almacen" ADD CONSTRAINT "sede_lotes_almacen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_lotes_almacen_idx" ON "lotes_almacen"("sede_establecimiento_id");

ALTER TABLE "movimientos_almacen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"movimientos_almacen"'::regclass AND conname = 'sede_movimientos_almacen_fk') THEN
    ALTER TABLE "movimientos_almacen" ADD CONSTRAINT "sede_movimientos_almacen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_movimientos_almacen_idx" ON "movimientos_almacen"("sede_establecimiento_id");

ALTER TABLE "transferencias_cabecera" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"transferencias_cabecera"'::regclass AND conname = 'sede_transferencias_cabecera_fk') THEN
    ALTER TABLE "transferencias_cabecera" ADD CONSTRAINT "sede_transferencias_cabecera_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_transferencias_cabecera_idx" ON "transferencias_cabecera"("sede_establecimiento_id");

ALTER TABLE "transferencias_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"transferencias_detalle"'::regclass AND conname = 'sede_transferencias_detalle_fk') THEN
    ALTER TABLE "transferencias_detalle" ADD CONSTRAINT "sede_transferencias_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_transferencias_detalle_idx" ON "transferencias_detalle"("sede_establecimiento_id");

ALTER TABLE "bajas_cabecera" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"bajas_cabecera"'::regclass AND conname = 'sede_bajas_cabecera_fk') THEN
    ALTER TABLE "bajas_cabecera" ADD CONSTRAINT "sede_bajas_cabecera_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_bajas_cabecera_idx" ON "bajas_cabecera"("sede_establecimiento_id");

ALTER TABLE "bajas_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"bajas_detalle"'::regclass AND conname = 'sede_bajas_detalle_fk') THEN
    ALTER TABLE "bajas_detalle" ADD CONSTRAINT "sede_bajas_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_bajas_detalle_idx" ON "bajas_detalle"("sede_establecimiento_id");

ALTER TABLE "stock_minimo_almacen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"stock_minimo_almacen"'::regclass AND conname = 'sede_stock_minimo_almacen_fk') THEN
    ALTER TABLE "stock_minimo_almacen" ADD CONSTRAINT "sede_stock_minimo_almacen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_stock_minimo_almacen_idx" ON "stock_minimo_almacen"("sede_establecimiento_id");

ALTER TABLE "farmadoc_sucursales" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"farmadoc_sucursales"'::regclass AND conname = 'sede_farmadoc_sucursales_fk') THEN
    ALTER TABLE "farmadoc_sucursales" ADD CONSTRAINT "sede_farmadoc_sucursales_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_farmadoc_sucursales_idx" ON "farmadoc_sucursales"("sede_establecimiento_id");

ALTER TABLE "farmadoc_movimientos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"farmadoc_movimientos"'::regclass AND conname = 'sede_farmadoc_movimientos_fk') THEN
    ALTER TABLE "farmadoc_movimientos" ADD CONSTRAINT "sede_farmadoc_movimientos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_farmadoc_movimientos_idx" ON "farmadoc_movimientos"("sede_establecimiento_id");

ALTER TABLE "farmadoc_movimiento_lineas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"farmadoc_movimiento_lineas"'::regclass AND conname = 'sede_farmadoc_movimiento_lineas_fk') THEN
    ALTER TABLE "farmadoc_movimiento_lineas" ADD CONSTRAINT "sede_farmadoc_movimiento_lineas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_farmadoc_movimiento_lineas_idx" ON "farmadoc_movimiento_lineas"("sede_establecimiento_id");

ALTER TABLE "farmadoc_notificaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"farmadoc_notificaciones"'::regclass AND conname = 'sede_farmadoc_notificaciones_fk') THEN
    ALTER TABLE "farmadoc_notificaciones" ADD CONSTRAINT "sede_farmadoc_notificaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_farmadoc_notificaciones_idx" ON "farmadoc_notificaciones"("sede_establecimiento_id");

ALTER TABLE "caf_articulos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_articulos"'::regclass AND conname = 'sede_caf_articulos_fk') THEN
    ALTER TABLE "caf_articulos" ADD CONSTRAINT "sede_caf_articulos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_articulos_idx" ON "caf_articulos"("sede_establecimiento_id");

ALTER TABLE "caf_clientes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_clientes"'::regclass AND conname = 'sede_caf_clientes_fk') THEN
    ALTER TABLE "caf_clientes" ADD CONSTRAINT "sede_caf_clientes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_clientes_idx" ON "caf_clientes"("sede_establecimiento_id");

ALTER TABLE "caf_cajas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_cajas"'::regclass AND conname = 'sede_caf_cajas_fk') THEN
    ALTER TABLE "caf_cajas" ADD CONSTRAINT "sede_caf_cajas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_cajas_idx" ON "caf_cajas"("sede_establecimiento_id");

ALTER TABLE "caf_promociones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_promociones"'::regclass AND conname = 'sede_caf_promociones_fk') THEN
    ALTER TABLE "caf_promociones" ADD CONSTRAINT "sede_caf_promociones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_promociones_idx" ON "caf_promociones"("sede_establecimiento_id");

ALTER TABLE "caf_ventas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_ventas"'::regclass AND conname = 'sede_caf_ventas_fk') THEN
    ALTER TABLE "caf_ventas" ADD CONSTRAINT "sede_caf_ventas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_ventas_idx" ON "caf_ventas"("sede_establecimiento_id");

ALTER TABLE "caf_detalle_ventas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_detalle_ventas"'::regclass AND conname = 'sede_caf_detalle_ventas_fk') THEN
    ALTER TABLE "caf_detalle_ventas" ADD CONSTRAINT "sede_caf_detalle_ventas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_detalle_ventas_idx" ON "caf_detalle_ventas"("sede_establecimiento_id");

ALTER TABLE "caf_movimientos_inventario" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_movimientos_inventario"'::regclass AND conname = 'sede_caf_movimientos_inventario_fk') THEN
    ALTER TABLE "caf_movimientos_inventario" ADD CONSTRAINT "sede_caf_movimientos_inventario_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_movimientos_inventario_idx" ON "caf_movimientos_inventario"("sede_establecimiento_id");

ALTER TABLE "caf_notificaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_notificaciones"'::regclass AND conname = 'sede_caf_notificaciones_fk') THEN
    ALTER TABLE "caf_notificaciones" ADD CONSTRAINT "sede_caf_notificaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_notificaciones_idx" ON "caf_notificaciones"("sede_establecimiento_id");

ALTER TABLE "activos_zonas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_zonas"'::regclass AND conname = 'sede_activos_zonas_fk') THEN
    ALTER TABLE "activos_zonas" ADD CONSTRAINT "sede_activos_zonas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_zonas_idx" ON "activos_zonas"("sede_establecimiento_id");

ALTER TABLE "activos_areas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_areas"'::regclass AND conname = 'sede_activos_areas_fk') THEN
    ALTER TABLE "activos_areas" ADD CONSTRAINT "sede_activos_areas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_areas_idx" ON "activos_areas"("sede_establecimiento_id");

ALTER TABLE "activos_custodios" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_custodios"'::regclass AND conname = 'sede_activos_custodios_fk') THEN
    ALTER TABLE "activos_custodios" ADD CONSTRAINT "sede_activos_custodios_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_custodios_idx" ON "activos_custodios"("sede_establecimiento_id");

ALTER TABLE "activos_fijos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_fijos"'::regclass AND conname = 'sede_activos_fijos_fk') THEN
    ALTER TABLE "activos_fijos" ADD CONSTRAINT "sede_activos_fijos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_fijos_idx" ON "activos_fijos"("sede_establecimiento_id");

ALTER TABLE "activos_asignaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_asignaciones"'::regclass AND conname = 'sede_activos_asignaciones_fk') THEN
    ALTER TABLE "activos_asignaciones" ADD CONSTRAINT "sede_activos_asignaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_asignaciones_idx" ON "activos_asignaciones"("sede_establecimiento_id");

ALTER TABLE "activos_salidas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_salidas"'::regclass AND conname = 'sede_activos_salidas_fk') THEN
    ALTER TABLE "activos_salidas" ADD CONSTRAINT "sede_activos_salidas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_salidas_idx" ON "activos_salidas"("sede_establecimiento_id");

ALTER TABLE "enfermeria_notas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_notas"'::regclass AND conname = 'sede_enfermeria_notas_fk') THEN
    ALTER TABLE "enfermeria_notas" ADD CONSTRAINT "sede_enfermeria_notas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_notas_idx" ON "enfermeria_notas"("sede_establecimiento_id");

ALTER TABLE "enfermeria_planes_cuidado" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_planes_cuidado"'::regclass AND conname = 'sede_enfermeria_planes_cuidado_fk') THEN
    ALTER TABLE "enfermeria_planes_cuidado" ADD CONSTRAINT "sede_enfermeria_planes_cuidado_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_planes_cuidado_idx" ON "enfermeria_planes_cuidado"("sede_establecimiento_id");

ALTER TABLE "enfermeria_balance_hidrico" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_balance_hidrico"'::regclass AND conname = 'sede_enfermeria_balance_hidrico_fk') THEN
    ALTER TABLE "enfermeria_balance_hidrico" ADD CONSTRAINT "sede_enfermeria_balance_hidrico_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_balance_hidrico_idx" ON "enfermeria_balance_hidrico"("sede_establecimiento_id");

ALTER TABLE "enfermeria_valoraciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_valoraciones"'::regclass AND conname = 'sede_enfermeria_valoraciones_fk') THEN
    ALTER TABLE "enfermeria_valoraciones" ADD CONSTRAINT "sede_enfermeria_valoraciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_valoraciones_idx" ON "enfermeria_valoraciones"("sede_establecimiento_id");

ALTER TABLE "enfermeria_administraciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_administraciones"'::regclass AND conname = 'sede_enfermeria_administraciones_fk') THEN
    ALTER TABLE "enfermeria_administraciones" ADD CONSTRAINT "sede_enfermeria_administraciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_administraciones_idx" ON "enfermeria_administraciones"("sede_establecimiento_id");

ALTER TABLE "enfermeria_asignaciones_turno" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_asignaciones_turno"'::regclass AND conname = 'sede_enfermeria_asignaciones_turno_fk') THEN
    ALTER TABLE "enfermeria_asignaciones_turno" ADD CONSTRAINT "sede_enfermeria_asignaciones_turno_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_asignaciones_turno_idx" ON "enfermeria_asignaciones_turno"("sede_establecimiento_id");

ALTER TABLE "enfermeria_produccion_diaria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_produccion_diaria"'::regclass AND conname = 'sede_enfermeria_produccion_diaria_fk') THEN
    ALTER TABLE "enfermeria_produccion_diaria" ADD CONSTRAINT "sede_enfermeria_produccion_diaria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_produccion_diaria_idx" ON "enfermeria_produccion_diaria"("sede_establecimiento_id");

ALTER TABLE "enfermeria_pedidos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_pedidos"'::regclass AND conname = 'sede_enfermeria_pedidos_fk') THEN
    ALTER TABLE "enfermeria_pedidos" ADD CONSTRAINT "sede_enfermeria_pedidos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_pedidos_idx" ON "enfermeria_pedidos"("sede_establecimiento_id");

ALTER TABLE "enfermeria_pedidos_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_pedidos_detalle"'::regclass AND conname = 'sede_enfermeria_pedidos_detalle_fk') THEN
    ALTER TABLE "enfermeria_pedidos_detalle" ADD CONSTRAINT "sede_enfermeria_pedidos_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_pedidos_detalle_idx" ON "enfermeria_pedidos_detalle"("sede_establecimiento_id");

ALTER TABLE "inventarios_fisicos_cabecera" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"inventarios_fisicos_cabecera"'::regclass AND conname = 'sede_inventarios_fisicos_cabecera_fk') THEN
    ALTER TABLE "inventarios_fisicos_cabecera" ADD CONSTRAINT "sede_inventarios_fisicos_cabecera_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_inventarios_fisicos_cabecera_idx" ON "inventarios_fisicos_cabecera"("sede_establecimiento_id");

ALTER TABLE "inventarios_fisicos_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"inventarios_fisicos_detalle"'::regclass AND conname = 'sede_inventarios_fisicos_detalle_fk') THEN
    ALTER TABLE "inventarios_fisicos_detalle" ADD CONSTRAINT "sede_inventarios_fisicos_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_inventarios_fisicos_detalle_idx" ON "inventarios_fisicos_detalle"("sede_establecimiento_id");

ALTER TABLE "bitacora_almacen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"bitacora_almacen"'::regclass AND conname = 'sede_bitacora_almacen_fk') THEN
    ALTER TABLE "bitacora_almacen" ADD CONSTRAINT "sede_bitacora_almacen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_bitacora_almacen_idx" ON "bitacora_almacen"("sede_establecimiento_id");

ALTER TABLE "iin_almacenes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_almacenes"'::regclass AND conname = 'sede_iin_almacenes_fk') THEN
    ALTER TABLE "iin_almacenes" ADD CONSTRAINT "sede_iin_almacenes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_almacenes_idx" ON "iin_almacenes"("sede_establecimiento_id");

ALTER TABLE "iin_ingresos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_ingresos"'::regclass AND conname = 'sede_iin_ingresos_fk') THEN
    ALTER TABLE "iin_ingresos" ADD CONSTRAINT "sede_iin_ingresos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_ingresos_idx" ON "iin_ingresos"("sede_establecimiento_id");

ALTER TABLE "iin_lotes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_lotes"'::regclass AND conname = 'sede_iin_lotes_fk') THEN
    ALTER TABLE "iin_lotes" ADD CONSTRAINT "sede_iin_lotes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_lotes_idx" ON "iin_lotes"("sede_establecimiento_id");

ALTER TABLE "iin_salidas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_salidas"'::regclass AND conname = 'sede_iin_salidas_fk') THEN
    ALTER TABLE "iin_salidas" ADD CONSTRAINT "sede_iin_salidas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_salidas_idx" ON "iin_salidas"("sede_establecimiento_id");

ALTER TABLE "iin_salida_detalles" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_salida_detalles"'::regclass AND conname = 'sede_iin_salida_detalles_fk') THEN
    ALTER TABLE "iin_salida_detalles" ADD CONSTRAINT "sede_iin_salida_detalles_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_salida_detalles_idx" ON "iin_salida_detalles"("sede_establecimiento_id");

ALTER TABLE "iin_cierres" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_cierres"'::regclass AND conname = 'sede_iin_cierres_fk') THEN
    ALTER TABLE "iin_cierres" ADD CONSTRAINT "sede_iin_cierres_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_cierres_idx" ON "iin_cierres"("sede_establecimiento_id");

ALTER TABLE "iin_cierre_detalles" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_cierre_detalles"'::regclass AND conname = 'sede_iin_cierre_detalles_fk') THEN
    ALTER TABLE "iin_cierre_detalles" ADD CONSTRAINT "sede_iin_cierre_detalles_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_cierre_detalles_idx" ON "iin_cierre_detalles"("sede_establecimiento_id");

ALTER TABLE "iin_ajustes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_ajustes"'::regclass AND conname = 'sede_iin_ajustes_fk') THEN
    ALTER TABLE "iin_ajustes" ADD CONSTRAINT "sede_iin_ajustes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_ajustes_idx" ON "iin_ajustes"("sede_establecimiento_id");

ALTER TABLE "iin_stock_minimos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_stock_minimos"'::regclass AND conname = 'sede_iin_stock_minimos_fk') THEN
    ALTER TABLE "iin_stock_minimos" ADD CONSTRAINT "sede_iin_stock_minimos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_stock_minimos_idx" ON "iin_stock_minimos"("sede_establecimiento_id");

ALTER TABLE "iin_usuario_almacenes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_usuario_almacenes"'::regclass AND conname = 'sede_iin_usuario_almacenes_fk') THEN
    ALTER TABLE "iin_usuario_almacenes" ADD CONSTRAINT "sede_iin_usuario_almacenes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_usuario_almacenes_idx" ON "iin_usuario_almacenes"("sede_establecimiento_id");

ALTER TABLE "iin_transferencias" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_transferencias"'::regclass AND conname = 'sede_iin_transferencias_fk') THEN
    ALTER TABLE "iin_transferencias" ADD CONSTRAINT "sede_iin_transferencias_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_transferencias_idx" ON "iin_transferencias"("sede_establecimiento_id");

ALTER TABLE "iin_transferencia_detalles" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_transferencia_detalles"'::regclass AND conname = 'sede_iin_transferencia_detalles_fk') THEN
    ALTER TABLE "iin_transferencia_detalles" ADD CONSTRAINT "sede_iin_transferencia_detalles_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_transferencia_detalles_idx" ON "iin_transferencia_detalles"("sede_establecimiento_id");

ALTER TABLE "iin_reembolsos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_reembolsos"'::regclass AND conname = 'sede_iin_reembolsos_fk') THEN
    ALTER TABLE "iin_reembolsos" ADD CONSTRAINT "sede_iin_reembolsos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_reembolsos_idx" ON "iin_reembolsos"("sede_establecimiento_id");

ALTER TABLE "iin_reembolso_detalles" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_reembolso_detalles"'::regclass AND conname = 'sede_iin_reembolso_detalles_fk') THEN
    ALTER TABLE "iin_reembolso_detalles" ADD CONSTRAINT "sede_iin_reembolso_detalles_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_reembolso_detalles_idx" ON "iin_reembolso_detalles"("sede_establecimiento_id");

ALTER TABLE "alergias_paciente" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"alergias_paciente"'::regclass AND conname = 'sede_alergias_paciente_fk') THEN
    ALTER TABLE "alergias_paciente" ADD CONSTRAINT "sede_alergias_paciente_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_alergias_paciente_idx" ON "alergias_paciente"("sede_establecimiento_id");

ALTER TABLE "antecedentes_paciente" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"antecedentes_paciente"'::regclass AND conname = 'sede_antecedentes_paciente_fk') THEN
    ALTER TABLE "antecedentes_paciente" ADD CONSTRAINT "sede_antecedentes_paciente_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_antecedentes_paciente_idx" ON "antecedentes_paciente"("sede_establecimiento_id");

ALTER TABLE "rrhh_empleados" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_empleados"'::regclass AND conname = 'sede_rrhh_empleados_fk') THEN
    ALTER TABLE "rrhh_empleados" ADD CONSTRAINT "sede_rrhh_empleados_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_empleados_idx" ON "rrhh_empleados"("sede_establecimiento_id");

ALTER TABLE "rrhh_contratos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_contratos"'::regclass AND conname = 'sede_rrhh_contratos_fk') THEN
    ALTER TABLE "rrhh_contratos" ADD CONSTRAINT "sede_rrhh_contratos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_contratos_idx" ON "rrhh_contratos"("sede_establecimiento_id");

ALTER TABLE "rrhh_asistencias" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_asistencias"'::regclass AND conname = 'sede_rrhh_asistencias_fk') THEN
    ALTER TABLE "rrhh_asistencias" ADD CONSTRAINT "sede_rrhh_asistencias_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_asistencias_idx" ON "rrhh_asistencias"("sede_establecimiento_id");

ALTER TABLE "rrhh_saldos_vacacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_saldos_vacacion"'::regclass AND conname = 'sede_rrhh_saldos_vacacion_fk') THEN
    ALTER TABLE "rrhh_saldos_vacacion" ADD CONSTRAINT "sede_rrhh_saldos_vacacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_saldos_vacacion_idx" ON "rrhh_saldos_vacacion"("sede_establecimiento_id");

ALTER TABLE "rrhh_solicitudes_vacacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_solicitudes_vacacion"'::regclass AND conname = 'sede_rrhh_solicitudes_vacacion_fk') THEN
    ALTER TABLE "rrhh_solicitudes_vacacion" ADD CONSTRAINT "sede_rrhh_solicitudes_vacacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_solicitudes_vacacion_idx" ON "rrhh_solicitudes_vacacion"("sede_establecimiento_id");

ALTER TABLE "rrhh_empleado_supervisores" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_empleado_supervisores"'::regclass AND conname = 'sede_rrhh_empleado_supervisores_fk') THEN
    ALTER TABLE "rrhh_empleado_supervisores" ADD CONSTRAINT "sede_rrhh_empleado_supervisores_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_empleado_supervisores_idx" ON "rrhh_empleado_supervisores"("sede_establecimiento_id");

ALTER TABLE "rrhh_empleado_documentos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_empleado_documentos"'::regclass AND conname = 'sede_rrhh_empleado_documentos_fk') THEN
    ALTER TABLE "rrhh_empleado_documentos" ADD CONSTRAINT "sede_rrhh_empleado_documentos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_empleado_documentos_idx" ON "rrhh_empleado_documentos"("sede_establecimiento_id");

ALTER TABLE "rrhh_auditoria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_auditoria"'::regclass AND conname = 'sede_rrhh_auditoria_fk') THEN
    ALTER TABLE "rrhh_auditoria" ADD CONSTRAINT "sede_rrhh_auditoria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_auditoria_idx" ON "rrhh_auditoria"("sede_establecimiento_id");

ALTER TABLE "rrhh_expedientes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_expedientes"'::regclass AND conname = 'sede_rrhh_expedientes_fk') THEN
    ALTER TABLE "rrhh_expedientes" ADD CONSTRAINT "sede_rrhh_expedientes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_expedientes_idx" ON "rrhh_expedientes"("sede_establecimiento_id");

ALTER TABLE "rrhh_permisos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_permisos"'::regclass AND conname = 'sede_rrhh_permisos_fk') THEN
    ALTER TABLE "rrhh_permisos" ADD CONSTRAINT "sede_rrhh_permisos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_permisos_idx" ON "rrhh_permisos"("sede_establecimiento_id");

ALTER TABLE "rrhh_certificados_cit" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_certificados_cit"'::regclass AND conname = 'sede_rrhh_certificados_cit_fk') THEN
    ALTER TABLE "rrhh_certificados_cit" ADD CONSTRAINT "sede_rrhh_certificados_cit_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_certificados_cit_idx" ON "rrhh_certificados_cit"("sede_establecimiento_id");

ALTER TABLE "rrhh_adendas_consultoria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_adendas_consultoria"'::regclass AND conname = 'sede_rrhh_adendas_consultoria_fk') THEN
    ALTER TABLE "rrhh_adendas_consultoria" ADD CONSTRAINT "sede_rrhh_adendas_consultoria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_adendas_consultoria_idx" ON "rrhh_adendas_consultoria"("sede_establecimiento_id");

ALTER TABLE "rrhh_informes_consultoria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_informes_consultoria"'::regclass AND conname = 'sede_rrhh_informes_consultoria_fk') THEN
    ALTER TABLE "rrhh_informes_consultoria" ADD CONSTRAINT "sede_rrhh_informes_consultoria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_informes_consultoria_idx" ON "rrhh_informes_consultoria"("sede_establecimiento_id");

ALTER TABLE "rrhh_declaraciones_juradas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_declaraciones_juradas"'::regclass AND conname = 'sede_rrhh_declaraciones_juradas_fk') THEN
    ALTER TABLE "rrhh_declaraciones_juradas" ADD CONSTRAINT "sede_rrhh_declaraciones_juradas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_declaraciones_juradas_idx" ON "rrhh_declaraciones_juradas"("sede_establecimiento_id");

ALTER TABLE "enfermeria_grupos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_grupos"'::regclass AND conname = 'sede_enfermeria_grupos_fk') THEN
    ALTER TABLE "enfermeria_grupos" ADD CONSTRAINT "sede_enfermeria_grupos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_grupos_idx" ON "enfermeria_grupos"("sede_establecimiento_id");

ALTER TABLE "enfermeria_puestos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_puestos"'::regclass AND conname = 'sede_enfermeria_puestos_fk') THEN
    ALTER TABLE "enfermeria_puestos" ADD CONSTRAINT "sede_enfermeria_puestos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_puestos_idx" ON "enfermeria_puestos"("sede_establecimiento_id");

ALTER TABLE "enfermeria_roles_mensuales" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_roles_mensuales"'::regclass AND conname = 'sede_enfermeria_roles_mensuales_fk') THEN
    ALTER TABLE "enfermeria_roles_mensuales" ADD CONSTRAINT "sede_enfermeria_roles_mensuales_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_roles_mensuales_idx" ON "enfermeria_roles_mensuales"("sede_establecimiento_id");

ALTER TABLE "enfermeria_rol_turnos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_rol_turnos"'::regclass AND conname = 'sede_enfermeria_rol_turnos_fk') THEN
    ALTER TABLE "enfermeria_rol_turnos" ADD CONSTRAINT "sede_enfermeria_rol_turnos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_rol_turnos_idx" ON "enfermeria_rol_turnos"("sede_establecimiento_id");

ALTER TABLE "enfermeria_novedades" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_novedades"'::regclass AND conname = 'sede_enfermeria_novedades_fk') THEN
    ALTER TABLE "enfermeria_novedades" ADD CONSTRAINT "sede_enfermeria_novedades_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_novedades_idx" ON "enfermeria_novedades"("sede_establecimiento_id");

ALTER TABLE "enfermeria_rotaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_rotaciones"'::regclass AND conname = 'sede_enfermeria_rotaciones_fk') THEN
    ALTER TABLE "enfermeria_rotaciones" ADD CONSTRAINT "sede_enfermeria_rotaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_rotaciones_idx" ON "enfermeria_rotaciones"("sede_establecimiento_id");

ALTER TABLE "enfermeria_permutas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_permutas"'::regclass AND conname = 'sede_enfermeria_permutas_fk') THEN
    ALTER TABLE "enfermeria_permutas" ADD CONSTRAINT "sede_enfermeria_permutas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_permutas_idx" ON "enfermeria_permutas"("sede_establecimiento_id");

ALTER TABLE "enfermeria_informes_diarios" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_informes_diarios"'::regclass AND conname = 'sede_enfermeria_informes_diarios_fk') THEN
    ALTER TABLE "enfermeria_informes_diarios" ADD CONSTRAINT "sede_enfermeria_informes_diarios_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_informes_diarios_idx" ON "enfermeria_informes_diarios"("sede_establecimiento_id");

ALTER TABLE "enfermeria_informe_reportes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_informe_reportes"'::regclass AND conname = 'sede_enfermeria_informe_reportes_fk') THEN
    ALTER TABLE "enfermeria_informe_reportes" ADD CONSTRAINT "sede_enfermeria_informe_reportes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_informe_reportes_idx" ON "enfermeria_informe_reportes"("sede_establecimiento_id");

ALTER TABLE "enfermeria_informe_valores" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_informe_valores"'::regclass AND conname = 'sede_enfermeria_informe_valores_fk') THEN
    ALTER TABLE "enfermeria_informe_valores" ADD CONSTRAINT "sede_enfermeria_informe_valores_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_informe_valores_idx" ON "enfermeria_informe_valores"("sede_establecimiento_id");

ALTER TABLE "enfermeria_cuaderno_internacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_cuaderno_internacion"'::regclass AND conname = 'sede_enfermeria_cuaderno_internacion_fk') THEN
    ALTER TABLE "enfermeria_cuaderno_internacion" ADD CONSTRAINT "sede_enfermeria_cuaderno_internacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_cuaderno_internacion_idx" ON "enfermeria_cuaderno_internacion"("sede_establecimiento_id");

ALTER TABLE "enfermeria_cuaderno_emergencia" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_cuaderno_emergencia"'::regclass AND conname = 'sede_enfermeria_cuaderno_emergencia_fk') THEN
    ALTER TABLE "enfermeria_cuaderno_emergencia" ADD CONSTRAINT "sede_enfermeria_cuaderno_emergencia_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_cuaderno_emergencia_idx" ON "enfermeria_cuaderno_emergencia"("sede_establecimiento_id");

ALTER TABLE "certificados_incapacidad" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"certificados_incapacidad"'::regclass AND conname = 'sede_certificados_incapacidad_fk') THEN
    ALTER TABLE "certificados_incapacidad" ADD CONSTRAINT "sede_certificados_incapacidad_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_certificados_incapacidad_idx" ON "certificados_incapacidad"("sede_establecimiento_id");

ALTER TABLE "transiciones_incapacidad" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"transiciones_incapacidad"'::regclass AND conname = 'sede_transiciones_incapacidad_fk') THEN
    ALTER TABLE "transiciones_incapacidad" ADD CONSTRAINT "sede_transiciones_incapacidad_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_transiciones_incapacidad_idx" ON "transiciones_incapacidad"("sede_establecimiento_id");

ALTER TABLE "observaciones_incapacidad" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"observaciones_incapacidad"'::regclass AND conname = 'sede_observaciones_incapacidad_fk') THEN
    ALTER TABLE "observaciones_incapacidad" ADD CONSTRAINT "sede_observaciones_incapacidad_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_observaciones_incapacidad_idx" ON "observaciones_incapacidad"("sede_establecimiento_id");

ALTER TABLE "altas_medicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"altas_medicas"'::regclass AND conname = 'sede_altas_medicas_fk') THEN
    ALTER TABLE "altas_medicas" ADD CONSTRAINT "sede_altas_medicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_altas_medicas_idx" ON "altas_medicas"("sede_establecimiento_id");

ALTER TABLE "calculos_subsidio" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"calculos_subsidio"'::regclass AND conname = 'sede_calculos_subsidio_fk') THEN
    ALTER TABLE "calculos_subsidio" ADD CONSTRAINT "sede_calculos_subsidio_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_calculos_subsidio_idx" ON "calculos_subsidio"("sede_establecimiento_id");

ALTER TABLE "ausencias_laborales" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ausencias_laborales"'::regclass AND conname = 'sede_ausencias_laborales_fk') THEN
    ALTER TABLE "ausencias_laborales" ADD CONSTRAINT "sede_ausencias_laborales_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ausencias_laborales_idx" ON "ausencias_laborales"("sede_establecimiento_id");

ALTER TABLE "pagos_subsidio" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"pagos_subsidio"'::regclass AND conname = 'sede_pagos_subsidio_fk') THEN
    ALTER TABLE "pagos_subsidio" ADD CONSTRAINT "sede_pagos_subsidio_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_pagos_subsidio_idx" ON "pagos_subsidio"("sede_establecimiento_id");

ALTER TABLE "solicitudes_reconocimiento" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"solicitudes_reconocimiento"'::regclass AND conname = 'sede_solicitudes_reconocimiento_fk') THEN
    ALTER TABLE "solicitudes_reconocimiento" ADD CONSTRAINT "sede_solicitudes_reconocimiento_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_solicitudes_reconocimiento_idx" ON "solicitudes_reconocimiento"("sede_establecimiento_id");

ALTER TABLE "observaciones_reconocimiento" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"observaciones_reconocimiento"'::regclass AND conname = 'sede_observaciones_reconocimiento_fk') THEN
    ALTER TABLE "observaciones_reconocimiento" ADD CONSTRAINT "sede_observaciones_reconocimiento_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_observaciones_reconocimiento_idx" ON "observaciones_reconocimiento"("sede_establecimiento_id");

ALTER TABLE "compensaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"compensaciones"'::regclass AND conname = 'sede_compensaciones_fk') THEN
    ALTER TABLE "compensaciones" ADD CONSTRAINT "sede_compensaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_compensaciones_idx" ON "compensaciones"("sede_establecimiento_id");

ALTER TABLE "formularios" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"formularios"'::regclass AND conname = 'sede_formularios_fk') THEN
    ALTER TABLE "formularios" ADD CONSTRAINT "sede_formularios_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_formularios_idx" ON "formularios"("sede_establecimiento_id");

ALTER TABLE "movimientos_formulario" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"movimientos_formulario"'::regclass AND conname = 'sede_movimientos_formulario_fk') THEN
    ALTER TABLE "movimientos_formulario" ADD CONSTRAINT "sede_movimientos_formulario_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_movimientos_formulario_idx" ON "movimientos_formulario"("sede_establecimiento_id");

ALTER TABLE "lotes_desvinculacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"lotes_desvinculacion"'::regclass AND conname = 'sede_lotes_desvinculacion_fk') THEN
    ALTER TABLE "lotes_desvinculacion" ADD CONSTRAINT "sede_lotes_desvinculacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_lotes_desvinculacion_idx" ON "lotes_desvinculacion"("sede_establecimiento_id");

ALTER TABLE "detalles_lote_desvinculacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"detalles_lote_desvinculacion"'::regclass AND conname = 'sede_detalles_lote_desvinculacion_fk') THEN
    ALTER TABLE "detalles_lote_desvinculacion" ADD CONSTRAINT "sede_detalles_lote_desvinculacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_detalles_lote_desvinculacion_idx" ON "detalles_lote_desvinculacion"("sede_establecimiento_id");

ALTER TABLE "api_tokens" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"api_tokens"'::regclass AND conname = 'sede_api_tokens_fk') THEN
    ALTER TABLE "api_tokens" ADD CONSTRAINT "sede_api_tokens_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_api_tokens_idx" ON "api_tokens"("sede_establecimiento_id");

ALTER TABLE "accesos_api" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"accesos_api"'::regclass AND conname = 'sede_accesos_api_fk') THEN
    ALTER TABLE "accesos_api" ADD CONSTRAINT "sede_accesos_api_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_accesos_api_idx" ON "accesos_api"("sede_establecimiento_id");

ALTER TABLE farmadoc_notificaciones DROP CONSTRAINT IF EXISTS farmadoc_notif_dedupe_key;
DROP INDEX IF EXISTS farmadoc_notif_dedupe_key;
CREATE UNIQUE INDEX IF NOT EXISTS farmadoc_notif_sede_dedupe_key ON farmadoc_notificaciones
  (fdn_usuario_id, fdn_tipo, fdn_periodo_mes, fdn_periodo_anio, sede_establecimiento_id);

CREATE TEMP TABLE huellas_sedes_modulos (modelo text PRIMARY KEY, cantidad bigint, huella numeric) ON COMMIT DROP;
INSERT INTO huellas_sedes_modulos SELECT 'Consultorio', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "consultorios" t;
INSERT INTO huellas_sedes_modulos SELECT 'Medico', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "medicos" t;
INSERT INTO huellas_sedes_modulos SELECT 'Enfermera', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeras" t;
INSERT INTO huellas_sedes_modulos SELECT 'Almacen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "almacenes" t;
INSERT INTO huellas_sedes_modulos SELECT 'PlanillaCotizacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "planillas_cotizacion" t;
INSERT INTO huellas_sedes_modulos SELECT 'DetallePlanillaCotizacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "detalles_planilla_cotizacion" t;
INSERT INTO huellas_sedes_modulos SELECT 'FotoPersona', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "personas_fotos" t;
INSERT INTO huellas_sedes_modulos SELECT 'Afiliacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "afiliaciones" t;
INSERT INTO huellas_sedes_modulos SELECT 'RelacionFamiliar', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "relaciones_familiares" t;
INSERT INTO huellas_sedes_modulos SELECT 'DocumentoRespaldo', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "documentos_respaldo" t;
INSERT INTO huellas_sedes_modulos SELECT 'Baja', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "bajas" t;
INSERT INTO huellas_sedes_modulos SELECT 'ValidacionIdentidad', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "validaciones_identidad" t;
INSERT INTO huellas_sedes_modulos SELECT 'AuditoriaAfiliacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "auditoria_afiliacion" t;
INSERT INTO huellas_sedes_modulos SELECT 'Reserva', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "reservas" t;
INSERT INTO huellas_sedes_modulos SELECT 'Ausencia', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "ausencias" t;
INSERT INTO huellas_sedes_modulos SELECT 'PlanificacionMedica', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "planificaciones_medicas" t;
INSERT INTO huellas_sedes_modulos SELECT 'Interconsulta', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "interconsultas" t;
INSERT INTO huellas_sedes_modulos SELECT 'Prescripcion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "prescripciones" t;
INSERT INTO huellas_sedes_modulos SELECT 'ItemPrescripcion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "prescripcion_items" t;
INSERT INTO huellas_sedes_modulos SELECT 'Inventario', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "inventarios" t;
INSERT INTO huellas_sedes_modulos SELECT 'ReaccionAdversa', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "reacciones_adversas" t;
INSERT INTO huellas_sedes_modulos SELECT 'IngresoCabecera', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "ingresos_cabecera" t;
INSERT INTO huellas_sedes_modulos SELECT 'IngresoDetalle', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "ingresos_detalle" t;
INSERT INTO huellas_sedes_modulos SELECT 'RemisionCabecera', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "remisiones_cabecera" t;
INSERT INTO huellas_sedes_modulos SELECT 'RemisionDetalle', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "remisiones_detalle" t;
INSERT INTO huellas_sedes_modulos SELECT 'Cama', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "camas" t;
INSERT INTO huellas_sedes_modulos SELECT 'Quirofano', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "quirofanos" t;
INSERT INTO huellas_sedes_modulos SELECT 'EquipoImagen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "equipos_imagen" t;
INSERT INTO huellas_sedes_modulos SELECT 'EquipoLab', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "equipos_lab" t;
INSERT INTO huellas_sedes_modulos SELECT 'CamaUti', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "camas_uti" t;
INSERT INTO huellas_sedes_modulos SELECT 'EquipoUti', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "equipos_uti" t;
INSERT INTO huellas_sedes_modulos SELECT 'MonitoreoUti', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "monitoreo_uti" t;
INSERT INTO huellas_sedes_modulos SELECT 'Cirugia', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "programacion_quirurgica" t;
INSERT INTO huellas_sedes_modulos SELECT 'ChecklistPreop', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "checklist_preoperatorio" t;
INSERT INTO huellas_sedes_modulos SELECT 'PacientePostop', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "postoperatorio" t;
INSERT INTO huellas_sedes_modulos SELECT 'PacienteInternado', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "pacientes_internados" t;
INSERT INTO huellas_sedes_modulos SELECT 'MovimientoCensoEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "movimientos_censo_enfermeria" t;
INSERT INTO huellas_sedes_modulos SELECT 'CierreCensoEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "cierres_censo_enfermeria" t;
INSERT INTO huellas_sedes_modulos SELECT 'EvolucionMedica', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "evoluciones_medicas" t;
INSERT INTO huellas_sedes_modulos SELECT 'AsignacionDieta', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "asignaciones_dieta" t;
INSERT INTO huellas_sedes_modulos SELECT 'KardexPaciente', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "kardex_pacientes" t;
INSERT INTO huellas_sedes_modulos SELECT 'SolicitudAlta', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "solicitudes_alta" t;
INSERT INTO huellas_sedes_modulos SELECT 'Triaje', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "triaje" t;
INSERT INTO huellas_sedes_modulos SELECT 'PacienteObservacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "pacientes_observacion" t;
INSERT INTO huellas_sedes_modulos SELECT 'RecursoEmergencia', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "recursos_emergencia" t;
INSERT INTO huellas_sedes_modulos SELECT 'SolicitudLab', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "solicitudes_lab" t;
INSERT INTO huellas_sedes_modulos SELECT 'Muestra', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "muestras_lab" t;
INSERT INTO huellas_sedes_modulos SELECT 'ResultadoLab', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "resultados_lab" t;
INSERT INTO huellas_sedes_modulos SELECT 'SolicitudImagen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "solicitudes_imagen" t;
INSERT INTO huellas_sedes_modulos SELECT 'EstudioDicom', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "estudios_dicom" t;
INSERT INTO huellas_sedes_modulos SELECT 'InstanciaDicom', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "instancias_dicom" t;
INSERT INTO huellas_sedes_modulos SELECT 'EventoDicom', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "eventos_dicom" t;
INSERT INTO huellas_sedes_modulos SELECT 'ProgramacionImagen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "programacion_imagen" t;
INSERT INTO huellas_sedes_modulos SELECT 'InformeImagen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "informes_imagen" t;
INSERT INTO huellas_sedes_modulos SELECT 'EventoTrazabilidad', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "eventos_trazabilidad" t;
INSERT INTO huellas_sedes_modulos SELECT 'IndicadorAsuss', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "indicadores_asuss" t;
INSERT INTO huellas_sedes_modulos SELECT 'EventoAuditoria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "eventos_auditoria" t;
INSERT INTO huellas_sedes_modulos SELECT 'ReporteAsuss', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "reportes_asuss" t;
INSERT INTO huellas_sedes_modulos SELECT 'ArchivoAdjunto', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "archivos_adjuntos" t;
INSERT INTO huellas_sedes_modulos SELECT 'Ambulancia', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "ambulancias" t;
INSERT INTO huellas_sedes_modulos SELECT 'ServicioAmbulancia', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "servicios_ambulancia" t;
INSERT INTO huellas_sedes_modulos SELECT 'PersonalAmbulancia', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "personal_ambulancia" t;
INSERT INTO huellas_sedes_modulos SELECT 'AmbulanciaProgramacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "ambulancia_programacion" t;
INSERT INTO huellas_sedes_modulos SELECT 'Vehiculo', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "vehiculos" t;
INSERT INTO huellas_sedes_modulos SELECT 'Conductor', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "conductores" t;
INSERT INTO huellas_sedes_modulos SELECT 'AsignacionVehiculo', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "asignaciones_vehiculo" t;
INSERT INTO huellas_sedes_modulos SELECT 'SalidaVehiculo', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "salidas_vehiculo" t;
INSERT INTO huellas_sedes_modulos SELECT 'EntradaVehiculo', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "entradas_vehiculo" t;
INSERT INTO huellas_sedes_modulos SELECT 'Taller', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "talleres" t;
INSERT INTO huellas_sedes_modulos SELECT 'Repuesto', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "repuestos" t;
INSERT INTO huellas_sedes_modulos SELECT 'Mantenimiento', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "mantenimientos" t;
INSERT INTO huellas_sedes_modulos SELECT 'MantenimientoRepuesto', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "mantenimiento_repuestos" t;
INSERT INTO huellas_sedes_modulos SELECT 'HL7Mensaje', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "hl7_mensajes" t;
INSERT INTO huellas_sedes_modulos SELECT 'CasoSocial', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "casos_sociales" t;
INSERT INTO huellas_sedes_modulos SELECT 'CasoSocialSeguimiento', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "caso_social_seguimientos" t;
INSERT INTO huellas_sedes_modulos SELECT 'CasoSocialDerivacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "caso_social_derivaciones" t;
INSERT INTO huellas_sedes_modulos SELECT 'ConsentimientoAcceso', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "consentimientos_acceso" t;
INSERT INTO huellas_sedes_modulos SELECT 'NotaConsulta', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "notas_consulta" t;
INSERT INTO huellas_sedes_modulos SELECT 'AplicacionVacuna', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "aplicaciones_vacuna" t;
INSERT INTO huellas_sedes_modulos SELECT 'ConsultaOdontologica', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "consultas_odontologicas" t;
INSERT INTO huellas_sedes_modulos SELECT 'DonanteSangre', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "donantes_sangre" t;
INSERT INTO huellas_sedes_modulos SELECT 'UnidadSangre', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "unidades_sangre" t;
INSERT INTO huellas_sedes_modulos SELECT 'SolicitudTransfusion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "solicitudes_transfusion" t;
INSERT INTO huellas_sedes_modulos SELECT 'NotificacionEpidemiologica', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "notificaciones_epidemiologicas" t;
INSERT INTO huellas_sedes_modulos SELECT 'ConsentimientoProcedimiento', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "consentimientos_procedimiento" t;
INSERT INTO huellas_sedes_modulos SELECT 'FichaGinecologica', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "fichas_ginecologicas" t;
INSERT INTO huellas_sedes_modulos SELECT 'FichaObstetrica', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "fichas_obstetricas" t;
INSERT INTO huellas_sedes_modulos SELECT 'FichaPediatrica', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "fichas_pediatricas" t;
INSERT INTO huellas_sedes_modulos SELECT 'FichaOftalmologica', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "fichas_oftalmologicas" t;
INSERT INTO huellas_sedes_modulos SELECT 'LoteAlmacen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "lotes_almacen" t;
INSERT INTO huellas_sedes_modulos SELECT 'MovimientoAlmacen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "movimientos_almacen" t;
INSERT INTO huellas_sedes_modulos SELECT 'TransferenciaCabecera', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "transferencias_cabecera" t;
INSERT INTO huellas_sedes_modulos SELECT 'TransferenciaDetalle', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "transferencias_detalle" t;
INSERT INTO huellas_sedes_modulos SELECT 'BajaCabecera', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "bajas_cabecera" t;
INSERT INTO huellas_sedes_modulos SELECT 'BajaDetalle', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "bajas_detalle" t;
INSERT INTO huellas_sedes_modulos SELECT 'StockMinimoAlmacen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "stock_minimo_almacen" t;
INSERT INTO huellas_sedes_modulos SELECT 'FarmadocSucursal', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "farmadoc_sucursales" t;
INSERT INTO huellas_sedes_modulos SELECT 'FarmadocMovimiento', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "farmadoc_movimientos" t;
INSERT INTO huellas_sedes_modulos SELECT 'FarmadocMovimientoLinea', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "farmadoc_movimiento_lineas" t;
INSERT INTO huellas_sedes_modulos SELECT 'FarmadocNotificacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "farmadoc_notificaciones" t;
INSERT INTO huellas_sedes_modulos SELECT 'CafArticulo', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "caf_articulos" t;
INSERT INTO huellas_sedes_modulos SELECT 'CafCliente', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "caf_clientes" t;
INSERT INTO huellas_sedes_modulos SELECT 'CafCaja', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "caf_cajas" t;
INSERT INTO huellas_sedes_modulos SELECT 'CafPromocion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "caf_promociones" t;
INSERT INTO huellas_sedes_modulos SELECT 'CafVenta', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "caf_ventas" t;
INSERT INTO huellas_sedes_modulos SELECT 'CafDetalleVenta', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "caf_detalle_ventas" t;
INSERT INTO huellas_sedes_modulos SELECT 'CafMovimiento', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "caf_movimientos_inventario" t;
INSERT INTO huellas_sedes_modulos SELECT 'CafNotificacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "caf_notificaciones" t;
INSERT INTO huellas_sedes_modulos SELECT 'ActivoZona', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "activos_zonas" t;
INSERT INTO huellas_sedes_modulos SELECT 'ActivoArea', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "activos_areas" t;
INSERT INTO huellas_sedes_modulos SELECT 'ActivoCustodio', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "activos_custodios" t;
INSERT INTO huellas_sedes_modulos SELECT 'ActivoFijo', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "activos_fijos" t;
INSERT INTO huellas_sedes_modulos SELECT 'ActivoAsignacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "activos_asignaciones" t;
INSERT INTO huellas_sedes_modulos SELECT 'ActivoSalida', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "activos_salidas" t;
INSERT INTO huellas_sedes_modulos SELECT 'NotaEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_notas" t;
INSERT INTO huellas_sedes_modulos SELECT 'PlanCuidados', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_planes_cuidado" t;
INSERT INTO huellas_sedes_modulos SELECT 'BalanceHidrico', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_balance_hidrico" t;
INSERT INTO huellas_sedes_modulos SELECT 'ValoracionEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_valoraciones" t;
INSERT INTO huellas_sedes_modulos SELECT 'AdministracionMedicamento', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_administraciones" t;
INSERT INTO huellas_sedes_modulos SELECT 'AsignacionTurnoEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_asignaciones_turno" t;
INSERT INTO huellas_sedes_modulos SELECT 'ProduccionEnfermeriaDiaria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_produccion_diaria" t;
INSERT INTO huellas_sedes_modulos SELECT 'PedidoEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_pedidos" t;
INSERT INTO huellas_sedes_modulos SELECT 'DetallePedidoEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_pedidos_detalle" t;
INSERT INTO huellas_sedes_modulos SELECT 'InventarioFisicoCabecera', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "inventarios_fisicos_cabecera" t;
INSERT INTO huellas_sedes_modulos SELECT 'InventarioFisicoDetalle', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "inventarios_fisicos_detalle" t;
INSERT INTO huellas_sedes_modulos SELECT 'BitacoraAlmacen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "bitacora_almacen" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinAlmacen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_almacenes" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinIngreso', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_ingresos" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinLote', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_lotes" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinSalida', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_salidas" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinSalidaDetalle', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_salida_detalles" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinCierre', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_cierres" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinCierreDetalle', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_cierre_detalles" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinAjuste', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_ajustes" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinStockMinimo', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_stock_minimos" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinUsuarioAlmacen', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_usuario_almacenes" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinTransferencia', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_transferencias" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinTransferenciaDetalle', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_transferencia_detalles" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinReembolso', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_reembolsos" t;
INSERT INTO huellas_sedes_modulos SELECT 'IinReembolsoDetalle', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "iin_reembolso_detalles" t;
INSERT INTO huellas_sedes_modulos SELECT 'AlergiaPaciente', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "alergias_paciente" t;
INSERT INTO huellas_sedes_modulos SELECT 'AntecedentePaciente', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "antecedentes_paciente" t;
INSERT INTO huellas_sedes_modulos SELECT 'PersonalEmpleado', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_empleados" t;
INSERT INTO huellas_sedes_modulos SELECT 'ContratoPersonal', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_contratos" t;
INSERT INTO huellas_sedes_modulos SELECT 'AsistenciaPersonal', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_asistencias" t;
INSERT INTO huellas_sedes_modulos SELECT 'SaldoVacacionPersonal', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_saldos_vacacion" t;
INSERT INTO huellas_sedes_modulos SELECT 'SolicitudVacacionPersonal', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_solicitudes_vacacion" t;
INSERT INTO huellas_sedes_modulos SELECT 'RrhhEmpleadoSupervisor', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_empleado_supervisores" t;
INSERT INTO huellas_sedes_modulos SELECT 'RrhhDocumentoEmpleado', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_empleado_documentos" t;
INSERT INTO huellas_sedes_modulos SELECT 'RrhhAuditoria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_auditoria" t;
INSERT INTO huellas_sedes_modulos SELECT 'RrhhExpediente', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_expedientes" t;
INSERT INTO huellas_sedes_modulos SELECT 'RrhhPermiso', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_permisos" t;
INSERT INTO huellas_sedes_modulos SELECT 'RrhhCertificadoCit', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_certificados_cit" t;
INSERT INTO huellas_sedes_modulos SELECT 'RrhhAdendaConsultoria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_adendas_consultoria" t;
INSERT INTO huellas_sedes_modulos SELECT 'RrhhInformeConsultoria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_informes_consultoria" t;
INSERT INTO huellas_sedes_modulos SELECT 'RrhhDeclaracionJurada', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "rrhh_declaraciones_juradas" t;
INSERT INTO huellas_sedes_modulos SELECT 'GrupoEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_grupos" t;
INSERT INTO huellas_sedes_modulos SELECT 'PuestoEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_puestos" t;
INSERT INTO huellas_sedes_modulos SELECT 'RolMensualEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_roles_mensuales" t;
INSERT INTO huellas_sedes_modulos SELECT 'RolTurnoEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_rol_turnos" t;
INSERT INTO huellas_sedes_modulos SELECT 'NovedadEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_novedades" t;
INSERT INTO huellas_sedes_modulos SELECT 'RotacionEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_rotaciones" t;
INSERT INTO huellas_sedes_modulos SELECT 'PermutaEnfermeria', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_permutas" t;
INSERT INTO huellas_sedes_modulos SELECT 'InformeDiario', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_informes_diarios" t;
INSERT INTO huellas_sedes_modulos SELECT 'ReporteInforme', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_informe_reportes" t;
INSERT INTO huellas_sedes_modulos SELECT 'ValorInforme', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_informe_valores" t;
INSERT INTO huellas_sedes_modulos SELECT 'CuadernoInternacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_cuaderno_internacion" t;
INSERT INTO huellas_sedes_modulos SELECT 'CuadernoEmergencia', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "enfermeria_cuaderno_emergencia" t;
INSERT INTO huellas_sedes_modulos SELECT 'CertificadoIncapacidad', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "certificados_incapacidad" t;
INSERT INTO huellas_sedes_modulos SELECT 'TransicionIncapacidad', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "transiciones_incapacidad" t;
INSERT INTO huellas_sedes_modulos SELECT 'ObservacionIncapacidad', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "observaciones_incapacidad" t;
INSERT INTO huellas_sedes_modulos SELECT 'AltaMedica', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "altas_medicas" t;
INSERT INTO huellas_sedes_modulos SELECT 'CalculoSubsidio', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "calculos_subsidio" t;
INSERT INTO huellas_sedes_modulos SELECT 'AusenciaLaboral', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "ausencias_laborales" t;
INSERT INTO huellas_sedes_modulos SELECT 'PagoSubsidio', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "pagos_subsidio" t;
INSERT INTO huellas_sedes_modulos SELECT 'SolicitudReconocimiento', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "solicitudes_reconocimiento" t;
INSERT INTO huellas_sedes_modulos SELECT 'ObservacionReconocimiento', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "observaciones_reconocimiento" t;
INSERT INTO huellas_sedes_modulos SELECT 'Compensacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "compensaciones" t;
INSERT INTO huellas_sedes_modulos SELECT 'Formulario', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "formularios" t;
INSERT INTO huellas_sedes_modulos SELECT 'MovimientoFormulario', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "movimientos_formulario" t;
INSERT INTO huellas_sedes_modulos SELECT 'LoteDesvinculacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "lotes_desvinculacion" t;
INSERT INTO huellas_sedes_modulos SELECT 'DetalleLoteDesvinculacion', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "detalles_lote_desvinculacion" t;
INSERT INTO huellas_sedes_modulos SELECT 'ApiToken', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "api_tokens" t;
INSERT INTO huellas_sedes_modulos SELECT 'AccesoApi', count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM "accesos_api" t;
-- La bitácora impide UPDATE por diseño. Bloquear la tabla y suspender sólo
-- ese disparador durante la asignación de sede, comprobando todo su contenido.
LOCK TABLE bitacora_almacen IN ACCESS EXCLUSIVE MODE;
CREATE TEMP TABLE guardas_bitacora_sedes ON COMMIT DROP AS
 SELECT t.tgname, t.tgenabled FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
 WHERE t.tgrelid='bitacora_almacen'::regclass AND NOT t.tgisinternal AND p.proname='bitacora_almacen_inmutable';
CREATE TEMP TABLE huella_bitacora_sedes ON COMMIT DROP AS
 SELECT count(*) cantidad, COALESCE(sum(hashtextextended((to_jsonb(b)-'sede_establecimiento_id')::text,0)::numeric),0) huella
 FROM bitacora_almacen b;
DO $$ DECLARE g record; BEGIN
 FOR g IN SELECT * FROM guardas_bitacora_sedes WHERE tgenabled <> 'D' LOOP
  EXECUTE format('ALTER TABLE bitacora_almacen DISABLE TRIGGER %I', g.tgname);
 END LOOP;
END $$;
CREATE TEMP TABLE resumen_sedes_modulos (modelo text, criterio text, cantidad bigint) ON COMMIT DROP;
CREATE TEMP TABLE equivalencias_sedes_modulos ON COMMIT DROP AS
 SELECT e->>'codigo' codigo, e->>'nombre' nombre, e->'claves' claves, s.stb_id sede_id
 FROM jsonb_array_elements('[{"codigo":"LP-OFICINA-NACIONAL","nombre":"Oficina Nacional - Caja de Salud de Caminos y R.A.","claves":["oficinanacionalcajadesaluddecaminosyra","lpoficinanacional","oficinanacional","administracioncentral","oficinanacionaladministracioncentral","nacional","central","edificiooficinaadministrativa1c","oficinasadministrativasobrajes1c","oficinaadministrativa1c"]},{"codigo":"LP-REGIONAL-SOPOCACHI","nombre":"Regional La Paz / Sopocachi - Caja de Salud de Caminos y R.A.","claves":["regionallapazsopocachicajadesaluddecaminosyra","lpregionalsopocachi","lapaz","regionallapaz","sopocachi","policonsultoriosopocachi","regionallapazpoliconsultoriosopocachi","policlinicolapaz","policonsultoriolapaz"]},{"codigo":"LP-HOSP-OBRAJES","nombre":"Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.","claves":["hospitaldesegundoniveldeobrajescajadesaluddecaminosyra","lphospobrajes","hospital","obrajes","hospitalobrajes","hospitaldeobrajes","hospitalcajadesaluddecaminos","hospitaldesegundoniveldeobrajes","hospitallapaz","hospitalsegundonivellapazobrajes"]},{"codigo":"CB-REGIONAL","nombre":"Regional Cochabamba - Caja de Salud de Caminos y R.A.","claves":["regionalcochabambacajadesaluddecaminosyra","cbregional","cochabamba","regionalcochabamba","policlinicocochabamba","policonsultoriocochabamba"]},{"codigo":"SC-REGIONAL","nombre":"Regional Santa Cruz - Caja de Salud de Caminos y R.A.","claves":["regionalsantacruzcajadesaluddecaminosyra","scregional","santacruz","regionalsantacruz","santacruzdelasierra","policlinicosantacruz","policonsultoriosantacruz","hospitalsantacruz"]},{"codigo":"OR-REGIONAL","nombre":"Regional Oruro - Caja de Salud de Caminos y R.A.","claves":["regionalorurocajadesaluddecaminosyra","orregional","oruro","regionaloruro","policlinicooruro","policonsultoriooruro"]},{"codigo":"PT-REGIONAL","nombre":"Regional Potosí - Caja de Salud de Caminos y R.A.","claves":["regionalpotosicajadesaluddecaminosyra","ptregional","potosi","regionalpotosi","policlinicopotosi","policonsultoriopotosi"]},{"codigo":"CH-REGIONAL","nombre":"Regional Chuquisaca - Caja de Salud de Caminos y R.A.","claves":["regionalchuquisacacajadesaluddecaminosyra","chregional","chuquisaca","regionalchuquisaca","sucre","regionalsucre"]},{"codigo":"TJ-REGIONAL","nombre":"Regional Tarija - Caja de Salud de Caminos y R.A.","claves":["regionaltarijacajadesaluddecaminosyra","tjregional","tarija","regionaltarija","policlinicotarija","policonsultoriotarija"]},{"codigo":"BN-REGIONAL","nombre":"Regional Beni - Caja de Salud de Caminos y R.A.","claves":["regionalbenicajadesaluddecaminosyra","bnregional","beni","regionalbeni","trinidad","regionaltrinidad"]},{"codigo":"PD-REGIONAL","nombre":"Regional Pando - Caja de Salud de Caminos y R.A.","claves":["regionalpandocajadesaluddecaminosyra","pdregional","pando","regionalpando","cobija","regionalcobija"]},{"codigo":"LP-OFICINA-REGIONAL","nombre":"Oficina Regional La Paz - Caja de Salud de Caminos y R.A.","claves":["oficinaregionallapazcajadesaluddecaminosyra","lpoficinaregional","oficinaregionallapaz","oficinaregionalmiraflores","oficinaregionalzonasur","oficinaregionalmirafloreszonasur","giltapiarada"]},{"codigo":"TJ-OFICINA-YACUIBA","nombre":"Oficina Yacuiba - Caja de Salud de Caminos y R.A.","claves":["oficinayacuibacajadesaluddecaminosyra","tjoficinayacuiba","yacuiba","oficinayacuiba","regionalyacuiba","yacuibatarija","tarijayacuiba"]},{"codigo":"BN-REGIONAL-RIBERALTA","nombre":"Regional Riberalta - Caja de Salud de Caminos y R.A.","claves":["regionalriberaltacajadesaluddecaminosyra","bnregionalriberalta","riberalta","regionalriberalta","riberaltabeni","beniriberalta"]},{"codigo":"PT-POLICONSULTORIO-UYUNI","nombre":"Policonsultorio Uyuni - Caja de Salud de Caminos y R.A.","claves":["policonsultoriouyunicajadesaluddecaminosyra","ptpoliconsultoriouyuni","uyuni","policonsultoriouyuni","uyunipotosi","potosiuyuni"]},{"codigo":"LP-POLICLINICO-EL-ALTO","nombre":"Policlínico El Alto - Caja de Salud de Caminos y R.A.","claves":["policlinicoelaltocajadesaluddecaminosyra","lppoliclinicoelalto","elalto","policlinicoelalto","policonsultorioelalto","regionalelalto"]}]'::jsonb) e
 JOIN establecimientos s ON s.stb_nombre=e->>'nombre' AND s.stb_estado='activo';
DO $$ BEGIN
 IF (SELECT count(*) FROM equivalencias_sedes_modulos) <> 16 THEN
  RAISE EXCEPTION 'Ejecute primero 01_principal_y_desarrollo.sql actualizado; faltan sedes o hay duplicados';
 END IF;
END $$;
WITH filas AS (UPDATE "consultorios" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."cns_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Consultorio', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "medicos" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."mdc_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Medico', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "medicos" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."mdc_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Medico', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeras" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."enf_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Enfermera', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeras" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."enf_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Enfermera', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "almacenes" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e 
WHERE t."sede_establecimiento_id" IS NULL  AND e.claves ? regexp_replace(translate(lower(COALESCE(t."alm_nombre", '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Almacen', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "almacenes" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e 
WHERE t."sede_establecimiento_id" IS NULL  AND e.claves ? regexp_replace(translate(lower(COALESCE(t."alm_ubicacion", '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Almacen', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "documentos_respaldo" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."dcr_numero_documento") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DocumentoRespaldo', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "reservas" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."rsr_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Reserva', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "planificaciones_medicas" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."pln_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PlanificacionMedica', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "camas" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."cms_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Cama', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "quirofanos" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."qrf_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Quirofano', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "camas_uti" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."cut_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CamaUti', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "monitoreo_uti" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."mtu_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MonitoreoUti', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "programacion_quirurgica" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."crg_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Cirugia', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "checklist_preoperatorio" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."pre_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ChecklistPreop', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "postoperatorio" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."pop_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PacientePostop', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "pacientes_internados" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."ntr_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PacienteInternado', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "movimientos_censo_enfermeria" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."mce_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MovimientoCensoEnfermeria', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_alta" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."alt_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudAlta', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "triaje" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."trj_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Triaje', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "pacientes_observacion" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."obs_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PacienteObservacion', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_lab" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."sol_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudLab', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "muestras_lab" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."mst_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Muestra', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "resultados_lab" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."rsl_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ResultadoLab', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_imagen" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."sim_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudImagen', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "programacion_imagen" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."pim_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ProgramacionImagen', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "informes_imagen" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."inf_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'InformeImagen', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ambulancias" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."amb_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Ambulancia', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "servicios_ambulancia" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."sva_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ServicioAmbulancia', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "personal_ambulancia" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."pam_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PersonalAmbulancia', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "personal_ambulancia" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."pam_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PersonalAmbulancia', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "vehiculos" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."veh_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Vehiculo', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "conductores" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."cnd_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Conductor', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "casos_sociales" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."cst_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CasoSocial', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "aplicaciones_vacuna" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."apv_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AplicacionVacuna', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "aplicaciones_vacuna" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."apv_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AplicacionVacuna', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consultas_odontologicas" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."cod_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsultaOdontologica', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "donantes_sangre" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."dsg_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DonanteSangre', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_transfusion" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."sot_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudTransfusion', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "notificaciones_epidemiologicas" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."noe_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NotificacionEpidemiologica', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "notificaciones_epidemiologicas" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."noe_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NotificacionEpidemiologica', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consentimientos_procedimiento" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."cop_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsentimientoProcedimiento', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_ginecologicas" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."fgi_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaGinecologica', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_obstetricas" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."fob_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaObstetrica', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_pediatricas" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."fpe_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaPediatrica', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_oftalmologicas" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."fof_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaOftalmologica', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "farmadoc_sucursales" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e 
WHERE t."sede_establecimiento_id" IS NULL  AND e.claves ? regexp_replace(translate(lower(COALESCE(t."fds_nombre", '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FarmadocSucursal', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_zonas" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e 
WHERE t."sede_establecimiento_id" IS NULL  AND e.claves ? regexp_replace(translate(lower(COALESCE(t."azn_nombre", '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoZona', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_areas" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e 
WHERE t."sede_establecimiento_id" IS NULL  AND e.claves ? regexp_replace(translate(lower(COALESCE(t."aar_ubicacion", '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoArea', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_custodios" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."cus_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoCustodio', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_almacenes" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e 
WHERE t."sede_establecimiento_id" IS NULL  AND e.claves ? regexp_replace(translate(lower(COALESCE(t."alm_nombre", '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinAlmacen', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_ingresos" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e 
WHERE t."sede_establecimiento_id" IS NULL  AND e.claves ? regexp_replace(translate(lower(COALESCE(t."ing_almacen", '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinIngreso', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_salidas" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e 
WHERE t."sede_establecimiento_id" IS NULL  AND e.claves ? regexp_replace(translate(lower(COALESCE(t."sal_almacen_origen", '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinSalida', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_cierres" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e 
WHERE t."sede_establecimiento_id" IS NULL  AND e.claves ? regexp_replace(translate(lower(COALESCE(t."cie_almacen", '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinCierre', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_empleados" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , "rrhh_regionales" r
WHERE t."sede_establecimiento_id" IS NULL AND r."rrg_id" = t."pem_regional_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(r."rrg_nombre", '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PersonalEmpleado', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_empleados" t SET "sede_establecimiento_id" = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE t."sede_establecimiento_id" IS NULL AND p.per_numero_documento = btrim(t."pem_ci") RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PersonalEmpleado', 'documento_en_sede_unica', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "certificados_incapacidad" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."cit_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CertificadoIncapacidad', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "formularios" t SET "sede_establecimiento_id" = e.sede_id FROM equivalencias_sedes_modulos e , establecimientos s
WHERE t."sede_establecimiento_id" IS NULL AND s.stb_id = t."frm_establecimiento_id" AND e.claves ? regexp_replace(translate(lower(COALESCE(s.stb_nombre, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g') RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Formulario', 'ubicacion_identificada', count(*) FROM filas HAVING count(*) > 0;
DO $propagar$ DECLARE anterior bigint; actual bigint; BEGIN
 FOR vuelta IN 1..12 LOOP
  SELECT COALESCE(sum(cantidad),0) INTO anterior FROM resumen_sedes_modulos;
  WITH filas AS (UPDATE "detalles_planilla_cotizacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "planillas_cotizacion" p WHERE t."sede_establecimiento_id" IS NULL AND p."plc_id" = t."dpc_planilla_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DetallePlanillaCotizacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "personas_fotos" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."fot_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FotoPersona', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "afiliaciones" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."afl_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Afiliacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "relaciones_familiares" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."rlf_titular_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RelacionFamiliar', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "relaciones_familiares" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."rlf_beneficiario_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RelacionFamiliar', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "relaciones_familiares" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "documentos_respaldo" p WHERE t."sede_establecimiento_id" IS NULL AND p."dcr_id" = t."rlf_documento_respaldo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RelacionFamiliar', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "documentos_respaldo" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."dcr_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DocumentoRespaldo', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "documentos_respaldo" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "bajas" p WHERE t."sede_establecimiento_id" IS NULL AND p."baj_id" = t."dcr_baja_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DocumentoRespaldo', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "documentos_respaldo" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND p."cit_id" = t."dcr_certificado_incapacidad_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DocumentoRespaldo', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "documentos_respaldo" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "lotes_desvinculacion" p WHERE t."sede_establecimiento_id" IS NULL AND p."ldv_id" = t."dcr_lote_desvinculacion_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DocumentoRespaldo', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "bajas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."baj_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Baja', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "bajas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "bajas" p WHERE t."sede_establecimiento_id" IS NULL AND p."baj_id" = t."baj_baja_origen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Baja', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "validaciones_identidad" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."vld_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ValidacionIdentidad', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "reservas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."rsr_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Reserva', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "reservas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."rsr_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Reserva', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "reservas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "consultorios" p WHERE t."sede_establecimiento_id" IS NULL AND p."cns_id" = t."rsr_consultorio_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Reserva', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "reservas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "planificaciones_medicas" p WHERE t."sede_establecimiento_id" IS NULL AND p."pln_id" = t."rsr_planificacion_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Reserva', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ausencias" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."aus_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Ausencia', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "planificaciones_medicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."pln_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PlanificacionMedica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "planificaciones_medicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "consultorios" p WHERE t."sede_establecimiento_id" IS NULL AND p."cns_id" = t."pln_consultorio_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PlanificacionMedica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "interconsultas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."itc_paciente_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Interconsulta', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "interconsultas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."itc_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Interconsulta', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "prescripciones" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."prs_paciente_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Prescripcion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "prescripcion_items" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "prescripciones" p WHERE t."sede_establecimiento_id" IS NULL AND p."prs_id" = t."prs_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ItemPrescripcion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ingresos_cabecera" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."igc_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IngresoCabecera', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ingresos_detalle" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "ingresos_cabecera" p WHERE t."sede_establecimiento_id" IS NULL AND p."igc_id" = t."igd_cabecera_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IngresoDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "remisiones_cabecera" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."rmc_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RemisionCabecera', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "remisiones_cabecera" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."rmc_farmacia_destino_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RemisionCabecera', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "remisiones_detalle" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "remisiones_cabecera" p WHERE t."sede_establecimiento_id" IS NULL AND p."rmc_id" = t."rmd_cabecera_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RemisionDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "programacion_quirurgica" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."crg_cirujano_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Cirugia', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "postoperatorio" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."pop_cirujano_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PacientePostop', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "evoluciones_medicas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."vlc_paciente_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EvolucionMedica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_alta" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."alt_paciente_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudAlta', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_lab" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."sol_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudLab', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "resultados_lab" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."rsl_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ResultadoLab', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_imagen" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."sim_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudImagen', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "estudios_dicom" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "solicitudes_imagen" p WHERE t."sede_establecimiento_id" IS NULL AND p."sim_id" = t."edc_solicitud_imagen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EstudioDicom', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "instancias_dicom" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "estudios_dicom" p WHERE t."sede_establecimiento_id" IS NULL AND p."edc_id" = t."ind_estudio_dicom_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'InstanciaDicom', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ambulancias" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "vehiculos" p WHERE t."sede_establecimiento_id" IS NULL AND p."veh_id" = t."amb_vehiculo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Ambulancia', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "servicios_ambulancia" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "ambulancias" p WHERE t."sede_establecimiento_id" IS NULL AND p."amb_id" = t."sva_ambulancia_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ServicioAmbulancia', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "servicios_ambulancia" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "personal_ambulancia" p WHERE t."sede_establecimiento_id" IS NULL AND p."pam_id" = t."sva_personal_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ServicioAmbulancia', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ambulancia_programacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "ambulancias" p WHERE t."sede_establecimiento_id" IS NULL AND p."amb_id" = t."apg_ambulancia_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AmbulanciaProgramacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ambulancia_programacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "vehiculos" p WHERE t."sede_establecimiento_id" IS NULL AND p."veh_id" = t."apg_vehiculo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AmbulanciaProgramacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "asignaciones_vehiculo" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "conductores" p WHERE t."sede_establecimiento_id" IS NULL AND p."cnd_id" = t."asv_conductor_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AsignacionVehiculo', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "asignaciones_vehiculo" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "vehiculos" p WHERE t."sede_establecimiento_id" IS NULL AND p."veh_id" = t."asv_vehiculo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AsignacionVehiculo', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "salidas_vehiculo" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "asignaciones_vehiculo" p WHERE t."sede_establecimiento_id" IS NULL AND p."asv_id" = t."slv_asignacion_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SalidaVehiculo', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "entradas_vehiculo" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "salidas_vehiculo" p WHERE t."sede_establecimiento_id" IS NULL AND p."slv_id" = t."etv_salida_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EntradaVehiculo', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "mantenimientos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "vehiculos" p WHERE t."sede_establecimiento_id" IS NULL AND p."veh_id" = t."mtv_vehiculo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Mantenimiento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "mantenimientos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "talleres" p WHERE t."sede_establecimiento_id" IS NULL AND p."tlv_id" = t."mtv_taller_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Mantenimiento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "mantenimiento_repuestos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "mantenimientos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mtv_id" = t."mrv_mantenimiento_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MantenimientoRepuesto', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "mantenimiento_repuestos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "repuestos" p WHERE t."sede_establecimiento_id" IS NULL AND p."rpv_id" = t."mrv_repuesto_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MantenimientoRepuesto', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "casos_sociales" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."cst_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CasoSocial', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caso_social_seguimientos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "casos_sociales" p WHERE t."sede_establecimiento_id" IS NULL AND p."cst_id" = t."css_caso_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CasoSocialSeguimiento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caso_social_derivaciones" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "casos_sociales" p WHERE t."sede_establecimiento_id" IS NULL AND p."cst_id" = t."csd_caso_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CasoSocialDerivacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consentimientos_acceso" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."cac_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsentimientoAcceso', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "notas_consulta" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."ntc_paciente_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NotaConsulta', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "aplicaciones_vacuna" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."apv_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AplicacionVacuna', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consultas_odontologicas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."cod_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsultaOdontologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consultas_odontologicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "reservas" p WHERE t."sede_establecimiento_id" IS NULL AND p."rsr_id" = t."cod_reserva_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsultaOdontologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consultas_odontologicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "notas_consulta" p WHERE t."sede_establecimiento_id" IS NULL AND p."ntc_id" = t."cod_nota_consulta_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsultaOdontologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consultas_odontologicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."cod_odontologo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsultaOdontologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "unidades_sangre" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "donantes_sangre" p WHERE t."sede_establecimiento_id" IS NULL AND p."dsg_id" = t."uds_donante_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'UnidadSangre', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_transfusion" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."sot_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudTransfusion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_transfusion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."sot_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudTransfusion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_transfusion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "unidades_sangre" p WHERE t."sede_establecimiento_id" IS NULL AND p."uds_id" = t."sot_unidad_asignada_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudTransfusion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "notificaciones_epidemiologicas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."noe_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NotificacionEpidemiologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "notificaciones_epidemiologicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."noe_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NotificacionEpidemiologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consentimientos_procedimiento" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."cop_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsentimientoProcedimiento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consentimientos_procedimiento" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."cop_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsentimientoProcedimiento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_ginecologicas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."fgi_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaGinecologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_ginecologicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "reservas" p WHERE t."sede_establecimiento_id" IS NULL AND p."rsr_id" = t."fgi_reserva_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaGinecologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_ginecologicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "notas_consulta" p WHERE t."sede_establecimiento_id" IS NULL AND p."ntc_id" = t."fgi_nota_consulta_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaGinecologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_obstetricas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."fob_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaObstetrica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_obstetricas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "reservas" p WHERE t."sede_establecimiento_id" IS NULL AND p."rsr_id" = t."fob_reserva_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaObstetrica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_obstetricas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "notas_consulta" p WHERE t."sede_establecimiento_id" IS NULL AND p."ntc_id" = t."fob_nota_consulta_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaObstetrica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_pediatricas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."fpe_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaPediatrica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_pediatricas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "reservas" p WHERE t."sede_establecimiento_id" IS NULL AND p."rsr_id" = t."fpe_reserva_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaPediatrica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_pediatricas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "notas_consulta" p WHERE t."sede_establecimiento_id" IS NULL AND p."ntc_id" = t."fpe_nota_consulta_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaPediatrica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_oftalmologicas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."fof_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaOftalmologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_oftalmologicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "reservas" p WHERE t."sede_establecimiento_id" IS NULL AND p."rsr_id" = t."fof_reserva_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaOftalmologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_oftalmologicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "notas_consulta" p WHERE t."sede_establecimiento_id" IS NULL AND p."ntc_id" = t."fof_nota_consulta_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaOftalmologica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "lotes_almacen" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."lta_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'LoteAlmacen', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "movimientos_almacen" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."mva_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MovimientoAlmacen', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "movimientos_almacen" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "lotes_almacen" p WHERE t."sede_establecimiento_id" IS NULL AND p."lta_id" = t."mva_lote_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MovimientoAlmacen', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "transferencias_cabecera" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."trc_almacen_origen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'TransferenciaCabecera', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "transferencias_cabecera" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."trc_almacen_destino_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'TransferenciaCabecera', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "transferencias_detalle" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "transferencias_cabecera" p WHERE t."sede_establecimiento_id" IS NULL AND p."trc_id" = t."trt_cabecera_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'TransferenciaDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "bajas_cabecera" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."baj_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'BajaCabecera', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "bajas_detalle" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "bajas_cabecera" p WHERE t."sede_establecimiento_id" IS NULL AND p."baj_id" = t."bjd_cabecera_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'BajaDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "bajas_detalle" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "lotes_almacen" p WHERE t."sede_establecimiento_id" IS NULL AND p."lta_id" = t."bjd_lote_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'BajaDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "stock_minimo_almacen" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."smn_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'StockMinimoAlmacen', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "farmadoc_movimientos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "farmadoc_sucursales" p WHERE t."sede_establecimiento_id" IS NULL AND p."fds_id" = t."fdm_sucursal_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FarmadocMovimiento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "farmadoc_movimiento_lineas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "farmadoc_movimientos" p WHERE t."sede_establecimiento_id" IS NULL AND p."fdm_id" = t."fdl_movimiento_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FarmadocMovimientoLinea', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_promociones" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "caf_articulos" p WHERE t."sede_establecimiento_id" IS NULL AND p."art_id" = t."prm_articulo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafPromocion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_ventas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "caf_clientes" p WHERE t."sede_establecimiento_id" IS NULL AND p."cli_id" = t."vnt_cliente_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafVenta', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_ventas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "caf_cajas" p WHERE t."sede_establecimiento_id" IS NULL AND p."cja_id" = t."vnt_caja_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafVenta', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_ventas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "caf_promociones" p WHERE t."sede_establecimiento_id" IS NULL AND p."prm_id" = t."vnt_promocion_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafVenta', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_detalle_ventas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "caf_articulos" p WHERE t."sede_establecimiento_id" IS NULL AND p."art_id" = t."dtv_articulo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafDetalleVenta', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_detalle_ventas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "caf_ventas" p WHERE t."sede_establecimiento_id" IS NULL AND p."vnt_id" = t."dtv_venta_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafDetalleVenta', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_movimientos_inventario" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "caf_articulos" p WHERE t."sede_establecimiento_id" IS NULL AND p."art_id" = t."mvi_articulo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafMovimiento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_custodios" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "activos_areas" p WHERE t."sede_establecimiento_id" IS NULL AND p."aar_id" = t."cus_area_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoCustodio', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_fijos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "activos_zonas" p WHERE t."sede_establecimiento_id" IS NULL AND p."azn_id" = t."act_zona_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoFijo', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_asignaciones" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "activos_fijos" p WHERE t."sede_establecimiento_id" IS NULL AND p."act_id" = t."asg_activo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoAsignacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_asignaciones" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "activos_custodios" p WHERE t."sede_establecimiento_id" IS NULL AND p."cus_id" = t."asg_custodio_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoAsignacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_salidas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "activos_fijos" p WHERE t."sede_establecimiento_id" IS NULL AND p."act_id" = t."sld_activo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoSalida', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_notas" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."nen_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NotaEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_planes_cuidado" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."plc_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PlanCuidados', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_balance_hidrico" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."bhi_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'BalanceHidrico', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_valoraciones" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."ven_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ValoracionEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_administraciones" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."adm_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AdministracionMedicamento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_administraciones" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "prescripcion_items" p WHERE t."sede_establecimiento_id" IS NULL AND p."id" = t."adm_item_prescripcion_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AdministracionMedicamento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_pedidos_detalle" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeria_pedidos" p WHERE t."sede_establecimiento_id" IS NULL AND p."pen_id" = t."dpe_pedido_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DetallePedidoEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "inventarios_fisicos_cabecera" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."ifc_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'InventarioFisicoCabecera', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "inventarios_fisicos_detalle" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "inventarios_fisicos_cabecera" p WHERE t."sede_establecimiento_id" IS NULL AND p."ifc_id" = t."ifd_cabecera_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'InventarioFisicoDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "inventarios_fisicos_detalle" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "lotes_almacen" p WHERE t."sede_establecimiento_id" IS NULL AND p."lta_id" = t."ifd_lote_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'InventarioFisicoDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_ingresos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."ing_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinIngreso', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_lotes" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."lot_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinLote', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_lotes" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_ingresos" p WHERE t."sede_establecimiento_id" IS NULL AND p."ing_id" = t."lot_ingreso_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinLote', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_lotes" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_transferencias" p WHERE t."sede_establecimiento_id" IS NULL AND p."trf_id" = t."lot_transferencia_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinLote', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_salidas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."sal_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinSalida', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_salida_detalles" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_salidas" p WHERE t."sede_establecimiento_id" IS NULL AND p."sal_id" = t."sdt_salida_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinSalidaDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_salida_detalles" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_lotes" p WHERE t."sede_establecimiento_id" IS NULL AND p."lot_id" = t."sdt_lote_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinSalidaDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_cierre_detalles" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_cierres" p WHERE t."sede_establecimiento_id" IS NULL AND p."cie_id" = t."cid_cierre_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinCierreDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_ajustes" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_lotes" p WHERE t."sede_establecimiento_id" IS NULL AND p."lot_id" = t."aju_lote_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinAjuste', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_stock_minimos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."smi_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinStockMinimo', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_usuario_almacenes" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."ual_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinUsuarioAlmacen', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_transferencias" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."trf_origen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinTransferencia', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_transferencias" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."trf_destino_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinTransferencia', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_transferencia_detalles" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_transferencias" p WHERE t."sede_establecimiento_id" IS NULL AND p."trf_id" = t."tdt_transferencia_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinTransferenciaDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_transferencia_detalles" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_lotes" p WHERE t."sede_establecimiento_id" IS NULL AND p."lot_id" = t."tdt_lote_origen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinTransferenciaDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_transferencia_detalles" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_lotes" p WHERE t."sede_establecimiento_id" IS NULL AND p."lot_id" = t."tdt_lote_destino_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinTransferenciaDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_reembolsos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_almacenes" p WHERE t."sede_establecimiento_id" IS NULL AND p."alm_id" = t."rmb_almacen_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinReembolso', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_reembolso_detalles" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "iin_reembolsos" p WHERE t."sede_establecimiento_id" IS NULL AND p."rmb_id" = t."rbd_reembolso_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinReembolsoDetalle', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "alergias_paciente" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."alg_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AlergiaPaciente', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "antecedentes_paciente" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."ant_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AntecedentePaciente', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_contratos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."cpe_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ContratoPersonal', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_asistencias" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."asp_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AsistenciaPersonal', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_saldos_vacacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."svp_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SaldoVacacionPersonal', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_solicitudes_vacacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."svp_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudVacacionPersonal', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_empleado_supervisores" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."res_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhEmpleadoSupervisor', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_empleado_supervisores" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."res_supervisor_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhEmpleadoSupervisor', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_empleado_documentos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."edo_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhDocumentoEmpleado', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_expedientes" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."rxe_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhExpediente', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_permisos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."rpe_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhPermiso', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_certificados_cit" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."rct_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhCertificadoCit', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_adendas_consultoria" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."rac_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhAdendaConsultoria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_adendas_consultoria" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_contratos" p WHERE t."sede_establecimiento_id" IS NULL AND p."cpe_id" = t."rac_contrato_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhAdendaConsultoria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_informes_consultoria" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."ric_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhInformeConsultoria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_declaraciones_juradas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND p."pem_id" = t."rdj_empleado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhDeclaracionJurada', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_grupos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeras" p WHERE t."sede_establecimiento_id" IS NULL AND p."enf_id" = t."eng_supervisor_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'GrupoEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_puestos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeria_grupos" p WHERE t."sede_establecimiento_id" IS NULL AND p."eng_id" = t."eps_grupo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PuestoEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_puestos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeras" p WHERE t."sede_establecimiento_id" IS NULL AND p."enf_id" = t."eps_personal_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PuestoEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_rol_turnos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeria_roles_mensuales" p WHERE t."sede_establecimiento_id" IS NULL AND p."erm_id" = t."ert_rol_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RolTurnoEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_rol_turnos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeras" p WHERE t."sede_establecimiento_id" IS NULL AND p."enf_id" = t."ert_personal_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RolTurnoEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_rol_turnos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeras" p WHERE t."sede_establecimiento_id" IS NULL AND p."enf_id" = t."ert_reemplaza_a_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RolTurnoEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_rol_turnos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeria_grupos" p WHERE t."sede_establecimiento_id" IS NULL AND p."eng_id" = t."ert_grupo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RolTurnoEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_novedades" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeras" p WHERE t."sede_establecimiento_id" IS NULL AND p."enf_id" = t."eno_personal_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NovedadEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_rotaciones" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeras" p WHERE t."sede_establecimiento_id" IS NULL AND p."enf_id" = t."erot_personal_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RotacionEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_rotaciones" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeria_grupos" p WHERE t."sede_establecimiento_id" IS NULL AND p."eng_id" = t."erot_origen_grupo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RotacionEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_rotaciones" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeria_grupos" p WHERE t."sede_establecimiento_id" IS NULL AND p."eng_id" = t."erot_destino_grupo_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RotacionEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_permutas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeria_rol_turnos" p WHERE t."sede_establecimiento_id" IS NULL AND p."ert_id" = t."ept_turno_a_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PermutaEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_permutas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeria_rol_turnos" p WHERE t."sede_establecimiento_id" IS NULL AND p."ert_id" = t."ept_turno_b_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PermutaEnfermeria', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_informe_reportes" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeria_informes_diarios" p WHERE t."sede_establecimiento_id" IS NULL AND p."eid_id" = t."eir_informe_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ReporteInforme', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_informe_valores" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "enfermeria_informes_diarios" p WHERE t."sede_establecimiento_id" IS NULL AND p."eid_id" = t."eiv_informe_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ValorInforme', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "certificados_incapacidad" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."cit_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CertificadoIncapacidad', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "certificados_incapacidad" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."cit_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CertificadoIncapacidad', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "transiciones_incapacidad" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND p."cit_id" = t."tri_certificado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'TransicionIncapacidad', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "observaciones_incapacidad" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND p."cit_id" = t."obi_certificado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ObservacionIncapacidad', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "altas_medicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND p."cit_id" = t."alm_certificado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AltaMedica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "altas_medicas" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."alm_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AltaMedica', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "calculos_subsidio" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND p."cit_id" = t."csu_certificado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CalculoSubsidio', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "calculos_subsidio" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "calculos_subsidio" p WHERE t."sede_establecimiento_id" IS NULL AND p."csu_id" = t."csu_reemplazado_por_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CalculoSubsidio', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ausencias_laborales" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND p."cit_id" = t."aul_certificado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AusenciaLaboral', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "pagos_subsidio" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND p."cit_id" = t."psu_certificado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PagoSubsidio', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "pagos_subsidio" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "calculos_subsidio" p WHERE t."sede_establecimiento_id" IS NULL AND p."csu_id" = t."psu_calculo_subsidio_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PagoSubsidio', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "pagos_subsidio" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "planillas_cotizacion" p WHERE t."sede_establecimiento_id" IS NULL AND p."plc_id" = t."psu_planilla_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PagoSubsidio', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_reconocimiento" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND p."cit_id" = t."sre_certificado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudReconocimiento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_reconocimiento" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "pagos_subsidio" p WHERE t."sede_establecimiento_id" IS NULL AND p."psu_id" = t."sre_pago_subsidio_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudReconocimiento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "observaciones_reconocimiento" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "solicitudes_reconocimiento" p WHERE t."sede_establecimiento_id" IS NULL AND p."sre_id" = t."obr_solicitud_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ObservacionReconocimiento', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "compensaciones" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "solicitudes_reconocimiento" p WHERE t."sede_establecimiento_id" IS NULL AND p."sre_id" = t."cmp_solicitud_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Compensacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "compensaciones" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "planillas_cotizacion" p WHERE t."sede_establecimiento_id" IS NULL AND p."plc_id" = t."cmp_planilla_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Compensacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "formularios" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND p."cit_id" = t."frm_certificado_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Formulario', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "formularios" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "medicos" p WHERE t."sede_establecimiento_id" IS NULL AND p."mdc_id" = t."frm_medico_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Formulario', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "movimientos_formulario" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "formularios" p WHERE t."sede_establecimiento_id" IS NULL AND p."frm_id" = t."mfr_formulario_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MovimientoFormulario', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "detalles_lote_desvinculacion" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND p."per_id" = t."dld_persona_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DetalleLoteDesvinculacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "detalles_lote_desvinculacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "lotes_desvinculacion" p WHERE t."sede_establecimiento_id" IS NULL AND p."ldv_id" = t."dld_lote_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DetalleLoteDesvinculacion', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "accesos_api" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "api_tokens" p WHERE t."sede_establecimiento_id" IS NULL AND p."atk_id" = t."aac_token_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AccesoApi', 'registro_padre', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "auditoria_afiliacion" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND t."ada_entidad" = 'persona' AND t."ada_entidad_id" = p."per_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AuditoriaAfiliacion', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "auditoria_afiliacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "afiliaciones" p WHERE t."sede_establecimiento_id" IS NULL AND t."ada_entidad" = 'afiliacion' AND t."ada_entidad_id" = p."afl_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AuditoriaAfiliacion', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "auditoria_afiliacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "relaciones_familiares" p WHERE t."sede_establecimiento_id" IS NULL AND t."ada_entidad" = 'relacion_familiar' AND t."ada_entidad_id" = p."rlf_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AuditoriaAfiliacion', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "auditoria_afiliacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "bajas" p WHERE t."sede_establecimiento_id" IS NULL AND t."ada_entidad" = 'baja' AND t."ada_entidad_id" = p."baj_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AuditoriaAfiliacion', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "auditoria_afiliacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "documentos_respaldo" p WHERE t."sede_establecimiento_id" IS NULL AND t."ada_entidad" = 'documento_respaldo' AND t."ada_entidad_id" = p."dcr_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AuditoriaAfiliacion', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "auditoria_afiliacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND t."ada_entidad" = 'certificado_incapacidad' AND t."ada_entidad_id" = p."cit_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AuditoriaAfiliacion', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "auditoria_afiliacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "activos_fijos" p WHERE t."sede_establecimiento_id" IS NULL AND t."ada_entidad" = 'activo_fijo' AND t."ada_entidad_id" = p."act_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AuditoriaAfiliacion', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "auditoria_afiliacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "vehiculos" p WHERE t."sede_establecimiento_id" IS NULL AND t."ada_entidad" = 'vehiculo' AND t."ada_entidad_id" = p."veh_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AuditoriaAfiliacion', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "auditoria_afiliacion" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND t."ada_entidad" = 'empleado' AND t."ada_entidad_id" = p."pem_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AuditoriaAfiliacion', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "archivos_adjuntos" t SET "sede_establecimiento_id" = p."per_establecimiento_id"
FROM "personas" p WHERE t."sede_establecimiento_id" IS NULL AND t."adj_entidad_tipo" = 'persona' AND t."adj_entidad_id" = p."per_id"
AND p."per_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ArchivoAdjunto', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "archivos_adjuntos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "afiliaciones" p WHERE t."sede_establecimiento_id" IS NULL AND t."adj_entidad_tipo" = 'afiliacion' AND t."adj_entidad_id" = p."afl_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ArchivoAdjunto', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "archivos_adjuntos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "relaciones_familiares" p WHERE t."sede_establecimiento_id" IS NULL AND t."adj_entidad_tipo" = 'relacion_familiar' AND t."adj_entidad_id" = p."rlf_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ArchivoAdjunto', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "archivos_adjuntos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "bajas" p WHERE t."sede_establecimiento_id" IS NULL AND t."adj_entidad_tipo" = 'baja' AND t."adj_entidad_id" = p."baj_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ArchivoAdjunto', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "archivos_adjuntos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "documentos_respaldo" p WHERE t."sede_establecimiento_id" IS NULL AND t."adj_entidad_tipo" = 'documento_respaldo' AND t."adj_entidad_id" = p."dcr_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ArchivoAdjunto', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "archivos_adjuntos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "certificados_incapacidad" p WHERE t."sede_establecimiento_id" IS NULL AND t."adj_entidad_tipo" = 'certificado_incapacidad' AND t."adj_entidad_id" = p."cit_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ArchivoAdjunto', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "archivos_adjuntos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "activos_fijos" p WHERE t."sede_establecimiento_id" IS NULL AND t."adj_entidad_tipo" = 'activo_fijo' AND t."adj_entidad_id" = p."act_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ArchivoAdjunto', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "archivos_adjuntos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "vehiculos" p WHERE t."sede_establecimiento_id" IS NULL AND t."adj_entidad_tipo" = 'vehiculo' AND t."adj_entidad_id" = p."veh_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ArchivoAdjunto', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "archivos_adjuntos" t SET "sede_establecimiento_id" = p."sede_establecimiento_id"
FROM "rrhh_empleados" p WHERE t."sede_establecimiento_id" IS NULL AND t."adj_entidad_tipo" = 'empleado' AND t."adj_entidad_id" = p."pem_id"
AND p."sede_establecimiento_id" IS NOT NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ArchivoAdjunto', 'entidad_vinculada', count(*) FROM filas HAVING count(*) > 0;
  SELECT COALESCE(sum(cantidad),0) INTO actual FROM resumen_sedes_modulos;
  EXIT WHEN anterior=actual;
 END LOOP;
END $propagar$;
WITH filas AS (UPDATE "consultorios" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Consultorio', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "medicos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Medico', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeras" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Enfermera', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "almacenes" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Almacen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "planillas_cotizacion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PlanillaCotizacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "detalles_planilla_cotizacion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DetallePlanillaCotizacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "personas_fotos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FotoPersona', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "afiliaciones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Afiliacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "relaciones_familiares" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RelacionFamiliar', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "documentos_respaldo" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DocumentoRespaldo', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "bajas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Baja', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "validaciones_identidad" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ValidacionIdentidad', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "auditoria_afiliacion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AuditoriaAfiliacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "reservas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Reserva', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ausencias" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Ausencia', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "planificaciones_medicas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PlanificacionMedica', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "interconsultas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Interconsulta', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "prescripciones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Prescripcion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "prescripcion_items" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ItemPrescripcion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "inventarios" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Inventario', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "reacciones_adversas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ReaccionAdversa', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ingresos_cabecera" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IngresoCabecera', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ingresos_detalle" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IngresoDetalle', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "remisiones_cabecera" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RemisionCabecera', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "remisiones_detalle" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RemisionDetalle', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "camas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Cama', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "quirofanos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Quirofano', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "equipos_imagen" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EquipoImagen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "equipos_lab" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EquipoLab', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "camas_uti" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CamaUti', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "equipos_uti" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EquipoUti', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "monitoreo_uti" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MonitoreoUti', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "programacion_quirurgica" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Cirugia', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "checklist_preoperatorio" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ChecklistPreop', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "postoperatorio" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PacientePostop', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "pacientes_internados" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PacienteInternado', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "movimientos_censo_enfermeria" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MovimientoCensoEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "cierres_censo_enfermeria" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CierreCensoEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "evoluciones_medicas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EvolucionMedica', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "asignaciones_dieta" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AsignacionDieta', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "kardex_pacientes" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'KardexPaciente', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_alta" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudAlta', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "triaje" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Triaje', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "pacientes_observacion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PacienteObservacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "recursos_emergencia" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RecursoEmergencia', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_lab" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudLab', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "muestras_lab" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Muestra', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "resultados_lab" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ResultadoLab', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_imagen" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudImagen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "estudios_dicom" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EstudioDicom', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "instancias_dicom" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'InstanciaDicom', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "eventos_dicom" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EventoDicom', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "programacion_imagen" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ProgramacionImagen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "informes_imagen" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'InformeImagen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "eventos_trazabilidad" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EventoTrazabilidad', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "indicadores_asuss" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IndicadorAsuss', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "eventos_auditoria" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EventoAuditoria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "reportes_asuss" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ReporteAsuss', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "archivos_adjuntos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ArchivoAdjunto', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ambulancias" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Ambulancia', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "servicios_ambulancia" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ServicioAmbulancia', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "personal_ambulancia" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PersonalAmbulancia', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ambulancia_programacion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AmbulanciaProgramacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "vehiculos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Vehiculo', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "conductores" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Conductor', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "asignaciones_vehiculo" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AsignacionVehiculo', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "salidas_vehiculo" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SalidaVehiculo', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "entradas_vehiculo" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'EntradaVehiculo', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "talleres" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Taller', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "repuestos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Repuesto', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "mantenimientos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Mantenimiento', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "mantenimiento_repuestos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MantenimientoRepuesto', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "hl7_mensajes" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'HL7Mensaje', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "casos_sociales" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CasoSocial', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caso_social_seguimientos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CasoSocialSeguimiento', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caso_social_derivaciones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CasoSocialDerivacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consentimientos_acceso" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsentimientoAcceso', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "notas_consulta" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NotaConsulta', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "aplicaciones_vacuna" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AplicacionVacuna', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consultas_odontologicas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsultaOdontologica', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "donantes_sangre" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DonanteSangre', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "unidades_sangre" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'UnidadSangre', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_transfusion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudTransfusion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "notificaciones_epidemiologicas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NotificacionEpidemiologica', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "consentimientos_procedimiento" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ConsentimientoProcedimiento', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_ginecologicas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaGinecologica', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_obstetricas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaObstetrica', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_pediatricas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaPediatrica', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "fichas_oftalmologicas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FichaOftalmologica', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "lotes_almacen" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'LoteAlmacen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "movimientos_almacen" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MovimientoAlmacen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "transferencias_cabecera" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'TransferenciaCabecera', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "transferencias_detalle" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'TransferenciaDetalle', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "bajas_cabecera" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'BajaCabecera', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "bajas_detalle" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'BajaDetalle', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "stock_minimo_almacen" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'StockMinimoAlmacen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "farmadoc_sucursales" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FarmadocSucursal', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "farmadoc_movimientos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FarmadocMovimiento', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "farmadoc_movimiento_lineas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FarmadocMovimientoLinea', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "farmadoc_notificaciones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'FarmadocNotificacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_articulos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafArticulo', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_clientes" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafCliente', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_cajas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafCaja', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_promociones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafPromocion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_ventas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafVenta', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_detalle_ventas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafDetalleVenta', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_movimientos_inventario" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafMovimiento', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "caf_notificaciones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CafNotificacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_zonas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoZona', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_areas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoArea', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_custodios" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoCustodio', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_fijos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoFijo', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_asignaciones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoAsignacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "activos_salidas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ActivoSalida', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_notas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NotaEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_planes_cuidado" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PlanCuidados', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_balance_hidrico" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'BalanceHidrico', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_valoraciones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ValoracionEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_administraciones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AdministracionMedicamento', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_asignaciones_turno" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AsignacionTurnoEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_produccion_diaria" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ProduccionEnfermeriaDiaria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_pedidos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PedidoEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_pedidos_detalle" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DetallePedidoEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "inventarios_fisicos_cabecera" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'InventarioFisicoCabecera', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "inventarios_fisicos_detalle" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'InventarioFisicoDetalle', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "bitacora_almacen" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'BitacoraAlmacen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_almacenes" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinAlmacen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_ingresos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinIngreso', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_lotes" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinLote', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_salidas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinSalida', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_salida_detalles" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinSalidaDetalle', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_cierres" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinCierre', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_cierre_detalles" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinCierreDetalle', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_ajustes" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinAjuste', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_stock_minimos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinStockMinimo', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_usuario_almacenes" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinUsuarioAlmacen', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_transferencias" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinTransferencia', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_transferencia_detalles" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinTransferenciaDetalle', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_reembolsos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinReembolso', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "iin_reembolso_detalles" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'IinReembolsoDetalle', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "alergias_paciente" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AlergiaPaciente', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "antecedentes_paciente" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AntecedentePaciente', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_empleados" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PersonalEmpleado', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_contratos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ContratoPersonal', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_asistencias" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AsistenciaPersonal', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_saldos_vacacion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SaldoVacacionPersonal', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_solicitudes_vacacion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudVacacionPersonal', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_empleado_supervisores" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhEmpleadoSupervisor', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_empleado_documentos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhDocumentoEmpleado', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_auditoria" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhAuditoria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_expedientes" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhExpediente', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_permisos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhPermiso', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_certificados_cit" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhCertificadoCit', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_adendas_consultoria" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhAdendaConsultoria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_informes_consultoria" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhInformeConsultoria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "rrhh_declaraciones_juradas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RrhhDeclaracionJurada', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_grupos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'GrupoEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_puestos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PuestoEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_roles_mensuales" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RolMensualEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_rol_turnos" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RolTurnoEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_novedades" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'NovedadEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_rotaciones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'RotacionEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_permutas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PermutaEnfermeria', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_informes_diarios" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'InformeDiario', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_informe_reportes" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ReporteInforme', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_informe_valores" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ValorInforme', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_cuaderno_internacion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CuadernoInternacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "enfermeria_cuaderno_emergencia" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CuadernoEmergencia', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "certificados_incapacidad" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CertificadoIncapacidad', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "transiciones_incapacidad" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'TransicionIncapacidad', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "observaciones_incapacidad" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ObservacionIncapacidad', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "altas_medicas" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AltaMedica', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "calculos_subsidio" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'CalculoSubsidio', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "ausencias_laborales" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AusenciaLaboral', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "pagos_subsidio" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'PagoSubsidio', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "solicitudes_reconocimiento" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'SolicitudReconocimiento', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "observaciones_reconocimiento" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ObservacionReconocimiento', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "compensaciones" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Compensacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "formularios" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'Formulario', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "movimientos_formulario" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'MovimientoFormulario', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "lotes_desvinculacion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'LoteDesvinculacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "detalles_lote_desvinculacion" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'DetalleLoteDesvinculacion', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "api_tokens" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'ApiToken', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
WITH filas AS (UPDATE "accesos_api" t SET "sede_establecimiento_id" =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE t."sede_establecimiento_id" IS NULL RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT 'AccesoApi', 'sin_ubicacion_oficina_nacional', count(*) FROM filas HAVING count(*) > 0;
DO $conservar$ DECLARE m jsonb; n bigint; h numeric; BEGIN
 FOR m IN SELECT value FROM jsonb_array_elements('[{"modelo":"Consultorio","tabla":"consultorios"},{"modelo":"Medico","tabla":"medicos"},{"modelo":"Enfermera","tabla":"enfermeras"},{"modelo":"Almacen","tabla":"almacenes"},{"modelo":"PlanillaCotizacion","tabla":"planillas_cotizacion"},{"modelo":"DetallePlanillaCotizacion","tabla":"detalles_planilla_cotizacion"},{"modelo":"FotoPersona","tabla":"personas_fotos"},{"modelo":"Afiliacion","tabla":"afiliaciones"},{"modelo":"RelacionFamiliar","tabla":"relaciones_familiares"},{"modelo":"DocumentoRespaldo","tabla":"documentos_respaldo"},{"modelo":"Baja","tabla":"bajas"},{"modelo":"ValidacionIdentidad","tabla":"validaciones_identidad"},{"modelo":"AuditoriaAfiliacion","tabla":"auditoria_afiliacion"},{"modelo":"Reserva","tabla":"reservas"},{"modelo":"Ausencia","tabla":"ausencias"},{"modelo":"PlanificacionMedica","tabla":"planificaciones_medicas"},{"modelo":"Interconsulta","tabla":"interconsultas"},{"modelo":"Prescripcion","tabla":"prescripciones"},{"modelo":"ItemPrescripcion","tabla":"prescripcion_items"},{"modelo":"Inventario","tabla":"inventarios"},{"modelo":"ReaccionAdversa","tabla":"reacciones_adversas"},{"modelo":"IngresoCabecera","tabla":"ingresos_cabecera"},{"modelo":"IngresoDetalle","tabla":"ingresos_detalle"},{"modelo":"RemisionCabecera","tabla":"remisiones_cabecera"},{"modelo":"RemisionDetalle","tabla":"remisiones_detalle"},{"modelo":"Cama","tabla":"camas"},{"modelo":"Quirofano","tabla":"quirofanos"},{"modelo":"EquipoImagen","tabla":"equipos_imagen"},{"modelo":"EquipoLab","tabla":"equipos_lab"},{"modelo":"CamaUti","tabla":"camas_uti"},{"modelo":"EquipoUti","tabla":"equipos_uti"},{"modelo":"MonitoreoUti","tabla":"monitoreo_uti"},{"modelo":"Cirugia","tabla":"programacion_quirurgica"},{"modelo":"ChecklistPreop","tabla":"checklist_preoperatorio"},{"modelo":"PacientePostop","tabla":"postoperatorio"},{"modelo":"PacienteInternado","tabla":"pacientes_internados"},{"modelo":"MovimientoCensoEnfermeria","tabla":"movimientos_censo_enfermeria"},{"modelo":"CierreCensoEnfermeria","tabla":"cierres_censo_enfermeria"},{"modelo":"EvolucionMedica","tabla":"evoluciones_medicas"},{"modelo":"AsignacionDieta","tabla":"asignaciones_dieta"},{"modelo":"KardexPaciente","tabla":"kardex_pacientes"},{"modelo":"SolicitudAlta","tabla":"solicitudes_alta"},{"modelo":"Triaje","tabla":"triaje"},{"modelo":"PacienteObservacion","tabla":"pacientes_observacion"},{"modelo":"RecursoEmergencia","tabla":"recursos_emergencia"},{"modelo":"SolicitudLab","tabla":"solicitudes_lab"},{"modelo":"Muestra","tabla":"muestras_lab"},{"modelo":"ResultadoLab","tabla":"resultados_lab"},{"modelo":"SolicitudImagen","tabla":"solicitudes_imagen"},{"modelo":"EstudioDicom","tabla":"estudios_dicom"},{"modelo":"InstanciaDicom","tabla":"instancias_dicom"},{"modelo":"EventoDicom","tabla":"eventos_dicom"},{"modelo":"ProgramacionImagen","tabla":"programacion_imagen"},{"modelo":"InformeImagen","tabla":"informes_imagen"},{"modelo":"EventoTrazabilidad","tabla":"eventos_trazabilidad"},{"modelo":"IndicadorAsuss","tabla":"indicadores_asuss"},{"modelo":"EventoAuditoria","tabla":"eventos_auditoria"},{"modelo":"ReporteAsuss","tabla":"reportes_asuss"},{"modelo":"ArchivoAdjunto","tabla":"archivos_adjuntos"},{"modelo":"Ambulancia","tabla":"ambulancias"},{"modelo":"ServicioAmbulancia","tabla":"servicios_ambulancia"},{"modelo":"PersonalAmbulancia","tabla":"personal_ambulancia"},{"modelo":"AmbulanciaProgramacion","tabla":"ambulancia_programacion"},{"modelo":"Vehiculo","tabla":"vehiculos"},{"modelo":"Conductor","tabla":"conductores"},{"modelo":"AsignacionVehiculo","tabla":"asignaciones_vehiculo"},{"modelo":"SalidaVehiculo","tabla":"salidas_vehiculo"},{"modelo":"EntradaVehiculo","tabla":"entradas_vehiculo"},{"modelo":"Taller","tabla":"talleres"},{"modelo":"Repuesto","tabla":"repuestos"},{"modelo":"Mantenimiento","tabla":"mantenimientos"},{"modelo":"MantenimientoRepuesto","tabla":"mantenimiento_repuestos"},{"modelo":"HL7Mensaje","tabla":"hl7_mensajes"},{"modelo":"CasoSocial","tabla":"casos_sociales"},{"modelo":"CasoSocialSeguimiento","tabla":"caso_social_seguimientos"},{"modelo":"CasoSocialDerivacion","tabla":"caso_social_derivaciones"},{"modelo":"ConsentimientoAcceso","tabla":"consentimientos_acceso"},{"modelo":"NotaConsulta","tabla":"notas_consulta"},{"modelo":"AplicacionVacuna","tabla":"aplicaciones_vacuna"},{"modelo":"ConsultaOdontologica","tabla":"consultas_odontologicas"},{"modelo":"DonanteSangre","tabla":"donantes_sangre"},{"modelo":"UnidadSangre","tabla":"unidades_sangre"},{"modelo":"SolicitudTransfusion","tabla":"solicitudes_transfusion"},{"modelo":"NotificacionEpidemiologica","tabla":"notificaciones_epidemiologicas"},{"modelo":"ConsentimientoProcedimiento","tabla":"consentimientos_procedimiento"},{"modelo":"FichaGinecologica","tabla":"fichas_ginecologicas"},{"modelo":"FichaObstetrica","tabla":"fichas_obstetricas"},{"modelo":"FichaPediatrica","tabla":"fichas_pediatricas"},{"modelo":"FichaOftalmologica","tabla":"fichas_oftalmologicas"},{"modelo":"LoteAlmacen","tabla":"lotes_almacen"},{"modelo":"MovimientoAlmacen","tabla":"movimientos_almacen"},{"modelo":"TransferenciaCabecera","tabla":"transferencias_cabecera"},{"modelo":"TransferenciaDetalle","tabla":"transferencias_detalle"},{"modelo":"BajaCabecera","tabla":"bajas_cabecera"},{"modelo":"BajaDetalle","tabla":"bajas_detalle"},{"modelo":"StockMinimoAlmacen","tabla":"stock_minimo_almacen"},{"modelo":"FarmadocSucursal","tabla":"farmadoc_sucursales"},{"modelo":"FarmadocMovimiento","tabla":"farmadoc_movimientos"},{"modelo":"FarmadocMovimientoLinea","tabla":"farmadoc_movimiento_lineas"},{"modelo":"FarmadocNotificacion","tabla":"farmadoc_notificaciones"},{"modelo":"CafArticulo","tabla":"caf_articulos"},{"modelo":"CafCliente","tabla":"caf_clientes"},{"modelo":"CafCaja","tabla":"caf_cajas"},{"modelo":"CafPromocion","tabla":"caf_promociones"},{"modelo":"CafVenta","tabla":"caf_ventas"},{"modelo":"CafDetalleVenta","tabla":"caf_detalle_ventas"},{"modelo":"CafMovimiento","tabla":"caf_movimientos_inventario"},{"modelo":"CafNotificacion","tabla":"caf_notificaciones"},{"modelo":"ActivoZona","tabla":"activos_zonas"},{"modelo":"ActivoArea","tabla":"activos_areas"},{"modelo":"ActivoCustodio","tabla":"activos_custodios"},{"modelo":"ActivoFijo","tabla":"activos_fijos"},{"modelo":"ActivoAsignacion","tabla":"activos_asignaciones"},{"modelo":"ActivoSalida","tabla":"activos_salidas"},{"modelo":"NotaEnfermeria","tabla":"enfermeria_notas"},{"modelo":"PlanCuidados","tabla":"enfermeria_planes_cuidado"},{"modelo":"BalanceHidrico","tabla":"enfermeria_balance_hidrico"},{"modelo":"ValoracionEnfermeria","tabla":"enfermeria_valoraciones"},{"modelo":"AdministracionMedicamento","tabla":"enfermeria_administraciones"},{"modelo":"AsignacionTurnoEnfermeria","tabla":"enfermeria_asignaciones_turno"},{"modelo":"ProduccionEnfermeriaDiaria","tabla":"enfermeria_produccion_diaria"},{"modelo":"PedidoEnfermeria","tabla":"enfermeria_pedidos"},{"modelo":"DetallePedidoEnfermeria","tabla":"enfermeria_pedidos_detalle"},{"modelo":"InventarioFisicoCabecera","tabla":"inventarios_fisicos_cabecera"},{"modelo":"InventarioFisicoDetalle","tabla":"inventarios_fisicos_detalle"},{"modelo":"BitacoraAlmacen","tabla":"bitacora_almacen"},{"modelo":"IinAlmacen","tabla":"iin_almacenes"},{"modelo":"IinIngreso","tabla":"iin_ingresos"},{"modelo":"IinLote","tabla":"iin_lotes"},{"modelo":"IinSalida","tabla":"iin_salidas"},{"modelo":"IinSalidaDetalle","tabla":"iin_salida_detalles"},{"modelo":"IinCierre","tabla":"iin_cierres"},{"modelo":"IinCierreDetalle","tabla":"iin_cierre_detalles"},{"modelo":"IinAjuste","tabla":"iin_ajustes"},{"modelo":"IinStockMinimo","tabla":"iin_stock_minimos"},{"modelo":"IinUsuarioAlmacen","tabla":"iin_usuario_almacenes"},{"modelo":"IinTransferencia","tabla":"iin_transferencias"},{"modelo":"IinTransferenciaDetalle","tabla":"iin_transferencia_detalles"},{"modelo":"IinReembolso","tabla":"iin_reembolsos"},{"modelo":"IinReembolsoDetalle","tabla":"iin_reembolso_detalles"},{"modelo":"AlergiaPaciente","tabla":"alergias_paciente"},{"modelo":"AntecedentePaciente","tabla":"antecedentes_paciente"},{"modelo":"PersonalEmpleado","tabla":"rrhh_empleados"},{"modelo":"ContratoPersonal","tabla":"rrhh_contratos"},{"modelo":"AsistenciaPersonal","tabla":"rrhh_asistencias"},{"modelo":"SaldoVacacionPersonal","tabla":"rrhh_saldos_vacacion"},{"modelo":"SolicitudVacacionPersonal","tabla":"rrhh_solicitudes_vacacion"},{"modelo":"RrhhEmpleadoSupervisor","tabla":"rrhh_empleado_supervisores"},{"modelo":"RrhhDocumentoEmpleado","tabla":"rrhh_empleado_documentos"},{"modelo":"RrhhAuditoria","tabla":"rrhh_auditoria"},{"modelo":"RrhhExpediente","tabla":"rrhh_expedientes"},{"modelo":"RrhhPermiso","tabla":"rrhh_permisos"},{"modelo":"RrhhCertificadoCit","tabla":"rrhh_certificados_cit"},{"modelo":"RrhhAdendaConsultoria","tabla":"rrhh_adendas_consultoria"},{"modelo":"RrhhInformeConsultoria","tabla":"rrhh_informes_consultoria"},{"modelo":"RrhhDeclaracionJurada","tabla":"rrhh_declaraciones_juradas"},{"modelo":"GrupoEnfermeria","tabla":"enfermeria_grupos"},{"modelo":"PuestoEnfermeria","tabla":"enfermeria_puestos"},{"modelo":"RolMensualEnfermeria","tabla":"enfermeria_roles_mensuales"},{"modelo":"RolTurnoEnfermeria","tabla":"enfermeria_rol_turnos"},{"modelo":"NovedadEnfermeria","tabla":"enfermeria_novedades"},{"modelo":"RotacionEnfermeria","tabla":"enfermeria_rotaciones"},{"modelo":"PermutaEnfermeria","tabla":"enfermeria_permutas"},{"modelo":"InformeDiario","tabla":"enfermeria_informes_diarios"},{"modelo":"ReporteInforme","tabla":"enfermeria_informe_reportes"},{"modelo":"ValorInforme","tabla":"enfermeria_informe_valores"},{"modelo":"CuadernoInternacion","tabla":"enfermeria_cuaderno_internacion"},{"modelo":"CuadernoEmergencia","tabla":"enfermeria_cuaderno_emergencia"},{"modelo":"CertificadoIncapacidad","tabla":"certificados_incapacidad"},{"modelo":"TransicionIncapacidad","tabla":"transiciones_incapacidad"},{"modelo":"ObservacionIncapacidad","tabla":"observaciones_incapacidad"},{"modelo":"AltaMedica","tabla":"altas_medicas"},{"modelo":"CalculoSubsidio","tabla":"calculos_subsidio"},{"modelo":"AusenciaLaboral","tabla":"ausencias_laborales"},{"modelo":"PagoSubsidio","tabla":"pagos_subsidio"},{"modelo":"SolicitudReconocimiento","tabla":"solicitudes_reconocimiento"},{"modelo":"ObservacionReconocimiento","tabla":"observaciones_reconocimiento"},{"modelo":"Compensacion","tabla":"compensaciones"},{"modelo":"Formulario","tabla":"formularios"},{"modelo":"MovimientoFormulario","tabla":"movimientos_formulario"},{"modelo":"LoteDesvinculacion","tabla":"lotes_desvinculacion"},{"modelo":"DetalleLoteDesvinculacion","tabla":"detalles_lote_desvinculacion"},{"modelo":"ApiToken","tabla":"api_tokens"},{"modelo":"AccesoApi","tabla":"accesos_api"}]'::jsonb) LOOP
  EXECUTE format('SELECT count(*), COALESCE(sum(hashtextextended((to_jsonb(t)-%L)::text,0)::numeric),0) FROM %I t',
    'sede_establecimiento_id',m->>'tabla') INTO n,h;
  IF EXISTS (SELECT 1 FROM huellas_sedes_modulos WHERE modelo=m->>'modelo' AND (cantidad<>n OR huella<>h)) THEN
    RAISE EXCEPTION 'Cambió el contenido operativo de %. Se revierte la asignación de sedes.', m->>'modelo';
  END IF;
 END LOOP;
END $conservar$;
DO $$ DECLARE g record; n bigint; h numeric; BEGIN
 SELECT count(*), COALESCE(sum(hashtextextended((to_jsonb(b)-'sede_establecimiento_id')::text,0)::numeric),0) INTO n,h FROM bitacora_almacen b;
 IF EXISTS (SELECT 1 FROM huella_bitacora_sedes WHERE cantidad<>n OR huella<>h) THEN
  RAISE EXCEPTION 'Se alteró el contenido de la bitácora; se revierte la migración';
 END IF;
 FOR g IN SELECT * FROM guardas_bitacora_sedes WHERE tgenabled <> 'D' LOOP
  EXECUTE format('ALTER TABLE bitacora_almacen ENABLE %s TRIGGER %I',
    CASE g.tgenabled WHEN 'A' THEN 'ALWAYS' WHEN 'R' THEN 'REPLICA' ELSE '' END, g.tgname);
 END LOOP;
END $$;
SELECT modelo, criterio, sum(cantidad) AS asignados FROM resumen_sedes_modulos GROUP BY modelo, criterio ORDER BY modelo, criterio;
SELECT 'Contenido operativo conservado en 184 modelos' AS verificacion;
-- Se confirma al finalizar todas las fases.
SELECT * FROM (SELECT 'Consultorio' AS modelo, count(*)::bigint AS sin_sede FROM "consultorios" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Medico' AS modelo, count(*)::bigint AS sin_sede FROM "medicos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Enfermera' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeras" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Almacen' AS modelo, count(*)::bigint AS sin_sede FROM "almacenes" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PlanillaCotizacion' AS modelo, count(*)::bigint AS sin_sede FROM "planillas_cotizacion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'DetallePlanillaCotizacion' AS modelo, count(*)::bigint AS sin_sede FROM "detalles_planilla_cotizacion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'FotoPersona' AS modelo, count(*)::bigint AS sin_sede FROM "personas_fotos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Afiliacion' AS modelo, count(*)::bigint AS sin_sede FROM "afiliaciones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RelacionFamiliar' AS modelo, count(*)::bigint AS sin_sede FROM "relaciones_familiares" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'DocumentoRespaldo' AS modelo, count(*)::bigint AS sin_sede FROM "documentos_respaldo" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Baja' AS modelo, count(*)::bigint AS sin_sede FROM "bajas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ValidacionIdentidad' AS modelo, count(*)::bigint AS sin_sede FROM "validaciones_identidad" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AuditoriaAfiliacion' AS modelo, count(*)::bigint AS sin_sede FROM "auditoria_afiliacion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Reserva' AS modelo, count(*)::bigint AS sin_sede FROM "reservas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Ausencia' AS modelo, count(*)::bigint AS sin_sede FROM "ausencias" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PlanificacionMedica' AS modelo, count(*)::bigint AS sin_sede FROM "planificaciones_medicas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Interconsulta' AS modelo, count(*)::bigint AS sin_sede FROM "interconsultas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Prescripcion' AS modelo, count(*)::bigint AS sin_sede FROM "prescripciones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ItemPrescripcion' AS modelo, count(*)::bigint AS sin_sede FROM "prescripcion_items" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Inventario' AS modelo, count(*)::bigint AS sin_sede FROM "inventarios" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ReaccionAdversa' AS modelo, count(*)::bigint AS sin_sede FROM "reacciones_adversas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IngresoCabecera' AS modelo, count(*)::bigint AS sin_sede FROM "ingresos_cabecera" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IngresoDetalle' AS modelo, count(*)::bigint AS sin_sede FROM "ingresos_detalle" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RemisionCabecera' AS modelo, count(*)::bigint AS sin_sede FROM "remisiones_cabecera" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RemisionDetalle' AS modelo, count(*)::bigint AS sin_sede FROM "remisiones_detalle" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Cama' AS modelo, count(*)::bigint AS sin_sede FROM "camas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Quirofano' AS modelo, count(*)::bigint AS sin_sede FROM "quirofanos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'EquipoImagen' AS modelo, count(*)::bigint AS sin_sede FROM "equipos_imagen" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'EquipoLab' AS modelo, count(*)::bigint AS sin_sede FROM "equipos_lab" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CamaUti' AS modelo, count(*)::bigint AS sin_sede FROM "camas_uti" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'EquipoUti' AS modelo, count(*)::bigint AS sin_sede FROM "equipos_uti" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'MonitoreoUti' AS modelo, count(*)::bigint AS sin_sede FROM "monitoreo_uti" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Cirugia' AS modelo, count(*)::bigint AS sin_sede FROM "programacion_quirurgica" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ChecklistPreop' AS modelo, count(*)::bigint AS sin_sede FROM "checklist_preoperatorio" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PacientePostop' AS modelo, count(*)::bigint AS sin_sede FROM "postoperatorio" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PacienteInternado' AS modelo, count(*)::bigint AS sin_sede FROM "pacientes_internados" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'MovimientoCensoEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "movimientos_censo_enfermeria" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CierreCensoEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "cierres_censo_enfermeria" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'EvolucionMedica' AS modelo, count(*)::bigint AS sin_sede FROM "evoluciones_medicas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AsignacionDieta' AS modelo, count(*)::bigint AS sin_sede FROM "asignaciones_dieta" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'KardexPaciente' AS modelo, count(*)::bigint AS sin_sede FROM "kardex_pacientes" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'SolicitudAlta' AS modelo, count(*)::bigint AS sin_sede FROM "solicitudes_alta" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Triaje' AS modelo, count(*)::bigint AS sin_sede FROM "triaje" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PacienteObservacion' AS modelo, count(*)::bigint AS sin_sede FROM "pacientes_observacion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RecursoEmergencia' AS modelo, count(*)::bigint AS sin_sede FROM "recursos_emergencia" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'SolicitudLab' AS modelo, count(*)::bigint AS sin_sede FROM "solicitudes_lab" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Muestra' AS modelo, count(*)::bigint AS sin_sede FROM "muestras_lab" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ResultadoLab' AS modelo, count(*)::bigint AS sin_sede FROM "resultados_lab" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'SolicitudImagen' AS modelo, count(*)::bigint AS sin_sede FROM "solicitudes_imagen" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'EstudioDicom' AS modelo, count(*)::bigint AS sin_sede FROM "estudios_dicom" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'InstanciaDicom' AS modelo, count(*)::bigint AS sin_sede FROM "instancias_dicom" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'EventoDicom' AS modelo, count(*)::bigint AS sin_sede FROM "eventos_dicom" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ProgramacionImagen' AS modelo, count(*)::bigint AS sin_sede FROM "programacion_imagen" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'InformeImagen' AS modelo, count(*)::bigint AS sin_sede FROM "informes_imagen" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'EventoTrazabilidad' AS modelo, count(*)::bigint AS sin_sede FROM "eventos_trazabilidad" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IndicadorAsuss' AS modelo, count(*)::bigint AS sin_sede FROM "indicadores_asuss" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'EventoAuditoria' AS modelo, count(*)::bigint AS sin_sede FROM "eventos_auditoria" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ReporteAsuss' AS modelo, count(*)::bigint AS sin_sede FROM "reportes_asuss" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ArchivoAdjunto' AS modelo, count(*)::bigint AS sin_sede FROM "archivos_adjuntos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Ambulancia' AS modelo, count(*)::bigint AS sin_sede FROM "ambulancias" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ServicioAmbulancia' AS modelo, count(*)::bigint AS sin_sede FROM "servicios_ambulancia" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PersonalAmbulancia' AS modelo, count(*)::bigint AS sin_sede FROM "personal_ambulancia" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AmbulanciaProgramacion' AS modelo, count(*)::bigint AS sin_sede FROM "ambulancia_programacion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Vehiculo' AS modelo, count(*)::bigint AS sin_sede FROM "vehiculos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Conductor' AS modelo, count(*)::bigint AS sin_sede FROM "conductores" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AsignacionVehiculo' AS modelo, count(*)::bigint AS sin_sede FROM "asignaciones_vehiculo" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'SalidaVehiculo' AS modelo, count(*)::bigint AS sin_sede FROM "salidas_vehiculo" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'EntradaVehiculo' AS modelo, count(*)::bigint AS sin_sede FROM "entradas_vehiculo" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Taller' AS modelo, count(*)::bigint AS sin_sede FROM "talleres" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Repuesto' AS modelo, count(*)::bigint AS sin_sede FROM "repuestos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Mantenimiento' AS modelo, count(*)::bigint AS sin_sede FROM "mantenimientos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'MantenimientoRepuesto' AS modelo, count(*)::bigint AS sin_sede FROM "mantenimiento_repuestos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'HL7Mensaje' AS modelo, count(*)::bigint AS sin_sede FROM "hl7_mensajes" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CasoSocial' AS modelo, count(*)::bigint AS sin_sede FROM "casos_sociales" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CasoSocialSeguimiento' AS modelo, count(*)::bigint AS sin_sede FROM "caso_social_seguimientos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CasoSocialDerivacion' AS modelo, count(*)::bigint AS sin_sede FROM "caso_social_derivaciones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ConsentimientoAcceso' AS modelo, count(*)::bigint AS sin_sede FROM "consentimientos_acceso" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'NotaConsulta' AS modelo, count(*)::bigint AS sin_sede FROM "notas_consulta" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AplicacionVacuna' AS modelo, count(*)::bigint AS sin_sede FROM "aplicaciones_vacuna" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ConsultaOdontologica' AS modelo, count(*)::bigint AS sin_sede FROM "consultas_odontologicas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'DonanteSangre' AS modelo, count(*)::bigint AS sin_sede FROM "donantes_sangre" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'UnidadSangre' AS modelo, count(*)::bigint AS sin_sede FROM "unidades_sangre" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'SolicitudTransfusion' AS modelo, count(*)::bigint AS sin_sede FROM "solicitudes_transfusion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'NotificacionEpidemiologica' AS modelo, count(*)::bigint AS sin_sede FROM "notificaciones_epidemiologicas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ConsentimientoProcedimiento' AS modelo, count(*)::bigint AS sin_sede FROM "consentimientos_procedimiento" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'FichaGinecologica' AS modelo, count(*)::bigint AS sin_sede FROM "fichas_ginecologicas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'FichaObstetrica' AS modelo, count(*)::bigint AS sin_sede FROM "fichas_obstetricas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'FichaPediatrica' AS modelo, count(*)::bigint AS sin_sede FROM "fichas_pediatricas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'FichaOftalmologica' AS modelo, count(*)::bigint AS sin_sede FROM "fichas_oftalmologicas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'LoteAlmacen' AS modelo, count(*)::bigint AS sin_sede FROM "lotes_almacen" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'MovimientoAlmacen' AS modelo, count(*)::bigint AS sin_sede FROM "movimientos_almacen" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'TransferenciaCabecera' AS modelo, count(*)::bigint AS sin_sede FROM "transferencias_cabecera" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'TransferenciaDetalle' AS modelo, count(*)::bigint AS sin_sede FROM "transferencias_detalle" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'BajaCabecera' AS modelo, count(*)::bigint AS sin_sede FROM "bajas_cabecera" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'BajaDetalle' AS modelo, count(*)::bigint AS sin_sede FROM "bajas_detalle" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'StockMinimoAlmacen' AS modelo, count(*)::bigint AS sin_sede FROM "stock_minimo_almacen" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'FarmadocSucursal' AS modelo, count(*)::bigint AS sin_sede FROM "farmadoc_sucursales" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'FarmadocMovimiento' AS modelo, count(*)::bigint AS sin_sede FROM "farmadoc_movimientos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'FarmadocMovimientoLinea' AS modelo, count(*)::bigint AS sin_sede FROM "farmadoc_movimiento_lineas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'FarmadocNotificacion' AS modelo, count(*)::bigint AS sin_sede FROM "farmadoc_notificaciones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CafArticulo' AS modelo, count(*)::bigint AS sin_sede FROM "caf_articulos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CafCliente' AS modelo, count(*)::bigint AS sin_sede FROM "caf_clientes" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CafCaja' AS modelo, count(*)::bigint AS sin_sede FROM "caf_cajas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CafPromocion' AS modelo, count(*)::bigint AS sin_sede FROM "caf_promociones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CafVenta' AS modelo, count(*)::bigint AS sin_sede FROM "caf_ventas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CafDetalleVenta' AS modelo, count(*)::bigint AS sin_sede FROM "caf_detalle_ventas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CafMovimiento' AS modelo, count(*)::bigint AS sin_sede FROM "caf_movimientos_inventario" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CafNotificacion' AS modelo, count(*)::bigint AS sin_sede FROM "caf_notificaciones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ActivoZona' AS modelo, count(*)::bigint AS sin_sede FROM "activos_zonas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ActivoArea' AS modelo, count(*)::bigint AS sin_sede FROM "activos_areas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ActivoCustodio' AS modelo, count(*)::bigint AS sin_sede FROM "activos_custodios" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ActivoFijo' AS modelo, count(*)::bigint AS sin_sede FROM "activos_fijos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ActivoAsignacion' AS modelo, count(*)::bigint AS sin_sede FROM "activos_asignaciones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ActivoSalida' AS modelo, count(*)::bigint AS sin_sede FROM "activos_salidas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'NotaEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_notas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PlanCuidados' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_planes_cuidado" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'BalanceHidrico' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_balance_hidrico" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ValoracionEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_valoraciones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AdministracionMedicamento' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_administraciones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AsignacionTurnoEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_asignaciones_turno" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ProduccionEnfermeriaDiaria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_produccion_diaria" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PedidoEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_pedidos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'DetallePedidoEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_pedidos_detalle" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'InventarioFisicoCabecera' AS modelo, count(*)::bigint AS sin_sede FROM "inventarios_fisicos_cabecera" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'InventarioFisicoDetalle' AS modelo, count(*)::bigint AS sin_sede FROM "inventarios_fisicos_detalle" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'BitacoraAlmacen' AS modelo, count(*)::bigint AS sin_sede FROM "bitacora_almacen" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinAlmacen' AS modelo, count(*)::bigint AS sin_sede FROM "iin_almacenes" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinIngreso' AS modelo, count(*)::bigint AS sin_sede FROM "iin_ingresos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinLote' AS modelo, count(*)::bigint AS sin_sede FROM "iin_lotes" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinSalida' AS modelo, count(*)::bigint AS sin_sede FROM "iin_salidas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinSalidaDetalle' AS modelo, count(*)::bigint AS sin_sede FROM "iin_salida_detalles" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinCierre' AS modelo, count(*)::bigint AS sin_sede FROM "iin_cierres" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinCierreDetalle' AS modelo, count(*)::bigint AS sin_sede FROM "iin_cierre_detalles" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinAjuste' AS modelo, count(*)::bigint AS sin_sede FROM "iin_ajustes" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinStockMinimo' AS modelo, count(*)::bigint AS sin_sede FROM "iin_stock_minimos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinUsuarioAlmacen' AS modelo, count(*)::bigint AS sin_sede FROM "iin_usuario_almacenes" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinTransferencia' AS modelo, count(*)::bigint AS sin_sede FROM "iin_transferencias" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinTransferenciaDetalle' AS modelo, count(*)::bigint AS sin_sede FROM "iin_transferencia_detalles" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinReembolso' AS modelo, count(*)::bigint AS sin_sede FROM "iin_reembolsos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'IinReembolsoDetalle' AS modelo, count(*)::bigint AS sin_sede FROM "iin_reembolso_detalles" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AlergiaPaciente' AS modelo, count(*)::bigint AS sin_sede FROM "alergias_paciente" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AntecedentePaciente' AS modelo, count(*)::bigint AS sin_sede FROM "antecedentes_paciente" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PersonalEmpleado' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_empleados" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ContratoPersonal' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_contratos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AsistenciaPersonal' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_asistencias" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'SaldoVacacionPersonal' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_saldos_vacacion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'SolicitudVacacionPersonal' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_solicitudes_vacacion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RrhhEmpleadoSupervisor' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_empleado_supervisores" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RrhhDocumentoEmpleado' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_empleado_documentos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RrhhAuditoria' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_auditoria" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RrhhExpediente' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_expedientes" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RrhhPermiso' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_permisos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RrhhCertificadoCit' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_certificados_cit" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RrhhAdendaConsultoria' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_adendas_consultoria" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RrhhInformeConsultoria' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_informes_consultoria" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RrhhDeclaracionJurada' AS modelo, count(*)::bigint AS sin_sede FROM "rrhh_declaraciones_juradas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'GrupoEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_grupos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PuestoEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_puestos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RolMensualEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_roles_mensuales" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RolTurnoEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_rol_turnos" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'NovedadEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_novedades" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'RotacionEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_rotaciones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PermutaEnfermeria' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_permutas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'InformeDiario' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_informes_diarios" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ReporteInforme' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_informe_reportes" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ValorInforme' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_informe_valores" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CuadernoInternacion' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_cuaderno_internacion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CuadernoEmergencia' AS modelo, count(*)::bigint AS sin_sede FROM "enfermeria_cuaderno_emergencia" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CertificadoIncapacidad' AS modelo, count(*)::bigint AS sin_sede FROM "certificados_incapacidad" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'TransicionIncapacidad' AS modelo, count(*)::bigint AS sin_sede FROM "transiciones_incapacidad" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ObservacionIncapacidad' AS modelo, count(*)::bigint AS sin_sede FROM "observaciones_incapacidad" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AltaMedica' AS modelo, count(*)::bigint AS sin_sede FROM "altas_medicas" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'CalculoSubsidio' AS modelo, count(*)::bigint AS sin_sede FROM "calculos_subsidio" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AusenciaLaboral' AS modelo, count(*)::bigint AS sin_sede FROM "ausencias_laborales" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'PagoSubsidio' AS modelo, count(*)::bigint AS sin_sede FROM "pagos_subsidio" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'SolicitudReconocimiento' AS modelo, count(*)::bigint AS sin_sede FROM "solicitudes_reconocimiento" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ObservacionReconocimiento' AS modelo, count(*)::bigint AS sin_sede FROM "observaciones_reconocimiento" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Compensacion' AS modelo, count(*)::bigint AS sin_sede FROM "compensaciones" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'Formulario' AS modelo, count(*)::bigint AS sin_sede FROM "formularios" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'MovimientoFormulario' AS modelo, count(*)::bigint AS sin_sede FROM "movimientos_formulario" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'LoteDesvinculacion' AS modelo, count(*)::bigint AS sin_sede FROM "lotes_desvinculacion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'DetalleLoteDesvinculacion' AS modelo, count(*)::bigint AS sin_sede FROM "detalles_lote_desvinculacion" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'ApiToken' AS modelo, count(*)::bigint AS sin_sede FROM "api_tokens" WHERE "sede_establecimiento_id" IS NULL
UNION ALL
SELECT 'AccesoApi' AS modelo, count(*)::bigint AS sin_sede FROM "accesos_api" WHERE "sede_establecimiento_id" IS NULL) controles WHERE sin_sede > 0;
-- Relaciones antiguas entre sedes diferentes: revisar antes de trasladar o
-- reutilizar recursos. El backend no expone esas referencias como propias.
SELECT * FROM (SELECT 'DetallePlanillaCotizacion' modelo, 'planilla' relacion, count(*)::bigint registros FROM "detalles_planilla_cotizacion" t
JOIN "planillas_cotizacion" p ON p."plc_id"=t."dpc_planilla_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FotoPersona' modelo, 'persona' relacion, count(*)::bigint registros FROM "personas_fotos" t
JOIN "personas" p ON p."per_id"=t."fot_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'Afiliacion' modelo, 'persona' relacion, count(*)::bigint registros FROM "afiliaciones" t
JOIN "personas" p ON p."per_id"=t."afl_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'RelacionFamiliar' modelo, 'titular' relacion, count(*)::bigint registros FROM "relaciones_familiares" t
JOIN "personas" p ON p."per_id"=t."rlf_titular_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'RelacionFamiliar' modelo, 'beneficiario' relacion, count(*)::bigint registros FROM "relaciones_familiares" t
JOIN "personas" p ON p."per_id"=t."rlf_beneficiario_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'RelacionFamiliar' modelo, 'documentoRespaldo' relacion, count(*)::bigint registros FROM "relaciones_familiares" t
JOIN "documentos_respaldo" p ON p."dcr_id"=t."rlf_documento_respaldo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'DocumentoRespaldo' modelo, 'persona' relacion, count(*)::bigint registros FROM "documentos_respaldo" t
JOIN "personas" p ON p."per_id"=t."dcr_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'DocumentoRespaldo' modelo, 'baja' relacion, count(*)::bigint registros FROM "documentos_respaldo" t
JOIN "bajas" p ON p."baj_id"=t."dcr_baja_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'DocumentoRespaldo' modelo, 'certificadoIncapacidad' relacion, count(*)::bigint registros FROM "documentos_respaldo" t
JOIN "certificados_incapacidad" p ON p."cit_id"=t."dcr_certificado_incapacidad_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'DocumentoRespaldo' modelo, 'loteDesvinculacion' relacion, count(*)::bigint registros FROM "documentos_respaldo" t
JOIN "lotes_desvinculacion" p ON p."ldv_id"=t."dcr_lote_desvinculacion_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Baja' modelo, 'persona' relacion, count(*)::bigint registros FROM "bajas" t
JOIN "personas" p ON p."per_id"=t."baj_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'Baja' modelo, 'bajaOrigen' relacion, count(*)::bigint registros FROM "bajas" t
JOIN "bajas" p ON p."baj_id"=t."baj_baja_origen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ValidacionIdentidad' modelo, 'persona' relacion, count(*)::bigint registros FROM "validaciones_identidad" t
JOIN "personas" p ON p."per_id"=t."vld_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'Reserva' modelo, 'persona' relacion, count(*)::bigint registros FROM "reservas" t
JOIN "personas" p ON p."per_id"=t."rsr_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'Reserva' modelo, 'medico' relacion, count(*)::bigint registros FROM "reservas" t
JOIN "medicos" p ON p."mdc_id"=t."rsr_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Reserva' modelo, 'consultorio' relacion, count(*)::bigint registros FROM "reservas" t
JOIN "consultorios" p ON p."cns_id"=t."rsr_consultorio_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Reserva' modelo, 'planificacion' relacion, count(*)::bigint registros FROM "reservas" t
JOIN "planificaciones_medicas" p ON p."pln_id"=t."rsr_planificacion_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Ausencia' modelo, 'medico' relacion, count(*)::bigint registros FROM "ausencias" t
JOIN "medicos" p ON p."mdc_id"=t."aus_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'PlanificacionMedica' modelo, 'medico' relacion, count(*)::bigint registros FROM "planificaciones_medicas" t
JOIN "medicos" p ON p."mdc_id"=t."pln_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'PlanificacionMedica' modelo, 'consultorio' relacion, count(*)::bigint registros FROM "planificaciones_medicas" t
JOIN "consultorios" p ON p."cns_id"=t."pln_consultorio_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Interconsulta' modelo, 'paciente' relacion, count(*)::bigint registros FROM "interconsultas" t
JOIN "personas" p ON p."per_id"=t."itc_paciente_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'Interconsulta' modelo, 'medico' relacion, count(*)::bigint registros FROM "interconsultas" t
JOIN "medicos" p ON p."mdc_id"=t."itc_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Prescripcion' modelo, 'paciente' relacion, count(*)::bigint registros FROM "prescripciones" t
JOIN "personas" p ON p."per_id"=t."prs_paciente_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'ItemPrescripcion' modelo, 'prescripcion' relacion, count(*)::bigint registros FROM "prescripcion_items" t
JOIN "prescripciones" p ON p."prs_id"=t."prs_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IngresoCabecera' modelo, 'almacen' relacion, count(*)::bigint registros FROM "ingresos_cabecera" t
JOIN "almacenes" p ON p."alm_id"=t."igc_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IngresoDetalle' modelo, 'cabecera' relacion, count(*)::bigint registros FROM "ingresos_detalle" t
JOIN "ingresos_cabecera" p ON p."igc_id"=t."igd_cabecera_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RemisionCabecera' modelo, 'almacen' relacion, count(*)::bigint registros FROM "remisiones_cabecera" t
JOIN "almacenes" p ON p."alm_id"=t."rmc_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RemisionCabecera' modelo, 'farmaciaDestino' relacion, count(*)::bigint registros FROM "remisiones_cabecera" t
JOIN "almacenes" p ON p."alm_id"=t."rmc_farmacia_destino_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RemisionDetalle' modelo, 'cabecera' relacion, count(*)::bigint registros FROM "remisiones_detalle" t
JOIN "remisiones_cabecera" p ON p."rmc_id"=t."rmd_cabecera_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Cirugia' modelo, 'cirujanoMedico' relacion, count(*)::bigint registros FROM "programacion_quirurgica" t
JOIN "medicos" p ON p."mdc_id"=t."crg_cirujano_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'PacientePostop' modelo, 'cirujanoMedico' relacion, count(*)::bigint registros FROM "postoperatorio" t
JOIN "medicos" p ON p."mdc_id"=t."pop_cirujano_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'EvolucionMedica' modelo, 'paciente' relacion, count(*)::bigint registros FROM "evoluciones_medicas" t
JOIN "personas" p ON p."per_id"=t."vlc_paciente_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'SolicitudAlta' modelo, 'paciente' relacion, count(*)::bigint registros FROM "solicitudes_alta" t
JOIN "personas" p ON p."per_id"=t."alt_paciente_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'SolicitudLab' modelo, 'medico' relacion, count(*)::bigint registros FROM "solicitudes_lab" t
JOIN "medicos" p ON p."mdc_id"=t."sol_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ResultadoLab' modelo, 'medico' relacion, count(*)::bigint registros FROM "resultados_lab" t
JOIN "medicos" p ON p."mdc_id"=t."rsl_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'SolicitudImagen' modelo, 'medico' relacion, count(*)::bigint registros FROM "solicitudes_imagen" t
JOIN "medicos" p ON p."mdc_id"=t."sim_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'EstudioDicom' modelo, 'solicitud' relacion, count(*)::bigint registros FROM "estudios_dicom" t
JOIN "solicitudes_imagen" p ON p."sim_id"=t."edc_solicitud_imagen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'InstanciaDicom' modelo, 'estudio' relacion, count(*)::bigint registros FROM "instancias_dicom" t
JOIN "estudios_dicom" p ON p."edc_id"=t."ind_estudio_dicom_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Ambulancia' modelo, 'vehiculo' relacion, count(*)::bigint registros FROM "ambulancias" t
JOIN "vehiculos" p ON p."veh_id"=t."amb_vehiculo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ServicioAmbulancia' modelo, 'ambulancia' relacion, count(*)::bigint registros FROM "servicios_ambulancia" t
JOIN "ambulancias" p ON p."amb_id"=t."sva_ambulancia_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ServicioAmbulancia' modelo, 'personal' relacion, count(*)::bigint registros FROM "servicios_ambulancia" t
JOIN "personal_ambulancia" p ON p."pam_id"=t."sva_personal_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'AmbulanciaProgramacion' modelo, 'ambulancia' relacion, count(*)::bigint registros FROM "ambulancia_programacion" t
JOIN "ambulancias" p ON p."amb_id"=t."apg_ambulancia_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'AmbulanciaProgramacion' modelo, 'vehiculo' relacion, count(*)::bigint registros FROM "ambulancia_programacion" t
JOIN "vehiculos" p ON p."veh_id"=t."apg_vehiculo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'AsignacionVehiculo' modelo, 'conductor' relacion, count(*)::bigint registros FROM "asignaciones_vehiculo" t
JOIN "conductores" p ON p."cnd_id"=t."asv_conductor_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'AsignacionVehiculo' modelo, 'vehiculo' relacion, count(*)::bigint registros FROM "asignaciones_vehiculo" t
JOIN "vehiculos" p ON p."veh_id"=t."asv_vehiculo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'SalidaVehiculo' modelo, 'asignacion' relacion, count(*)::bigint registros FROM "salidas_vehiculo" t
JOIN "asignaciones_vehiculo" p ON p."asv_id"=t."slv_asignacion_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'EntradaVehiculo' modelo, 'salida' relacion, count(*)::bigint registros FROM "entradas_vehiculo" t
JOIN "salidas_vehiculo" p ON p."slv_id"=t."etv_salida_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Mantenimiento' modelo, 'vehiculo' relacion, count(*)::bigint registros FROM "mantenimientos" t
JOIN "vehiculos" p ON p."veh_id"=t."mtv_vehiculo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Mantenimiento' modelo, 'taller' relacion, count(*)::bigint registros FROM "mantenimientos" t
JOIN "talleres" p ON p."tlv_id"=t."mtv_taller_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'MantenimientoRepuesto' modelo, 'mantenimiento' relacion, count(*)::bigint registros FROM "mantenimiento_repuestos" t
JOIN "mantenimientos" p ON p."mtv_id"=t."mrv_mantenimiento_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'MantenimientoRepuesto' modelo, 'repuesto' relacion, count(*)::bigint registros FROM "mantenimiento_repuestos" t
JOIN "repuestos" p ON p."rpv_id"=t."mrv_repuesto_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CasoSocial' modelo, 'persona' relacion, count(*)::bigint registros FROM "casos_sociales" t
JOIN "personas" p ON p."per_id"=t."cst_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'CasoSocialSeguimiento' modelo, 'caso' relacion, count(*)::bigint registros FROM "caso_social_seguimientos" t
JOIN "casos_sociales" p ON p."cst_id"=t."css_caso_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CasoSocialDerivacion' modelo, 'caso' relacion, count(*)::bigint registros FROM "caso_social_derivaciones" t
JOIN "casos_sociales" p ON p."cst_id"=t."csd_caso_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ConsentimientoAcceso' modelo, 'persona' relacion, count(*)::bigint registros FROM "consentimientos_acceso" t
JOIN "personas" p ON p."per_id"=t."cac_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'NotaConsulta' modelo, 'paciente' relacion, count(*)::bigint registros FROM "notas_consulta" t
JOIN "personas" p ON p."per_id"=t."ntc_paciente_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'AplicacionVacuna' modelo, 'persona' relacion, count(*)::bigint registros FROM "aplicaciones_vacuna" t
JOIN "personas" p ON p."per_id"=t."apv_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'ConsultaOdontologica' modelo, 'persona' relacion, count(*)::bigint registros FROM "consultas_odontologicas" t
JOIN "personas" p ON p."per_id"=t."cod_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'ConsultaOdontologica' modelo, 'reserva' relacion, count(*)::bigint registros FROM "consultas_odontologicas" t
JOIN "reservas" p ON p."rsr_id"=t."cod_reserva_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ConsultaOdontologica' modelo, 'notaConsulta' relacion, count(*)::bigint registros FROM "consultas_odontologicas" t
JOIN "notas_consulta" p ON p."ntc_id"=t."cod_nota_consulta_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ConsultaOdontologica' modelo, 'odontologo' relacion, count(*)::bigint registros FROM "consultas_odontologicas" t
JOIN "medicos" p ON p."mdc_id"=t."cod_odontologo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'UnidadSangre' modelo, 'donante' relacion, count(*)::bigint registros FROM "unidades_sangre" t
JOIN "donantes_sangre" p ON p."dsg_id"=t."uds_donante_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'SolicitudTransfusion' modelo, 'persona' relacion, count(*)::bigint registros FROM "solicitudes_transfusion" t
JOIN "personas" p ON p."per_id"=t."sot_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'SolicitudTransfusion' modelo, 'medico' relacion, count(*)::bigint registros FROM "solicitudes_transfusion" t
JOIN "medicos" p ON p."mdc_id"=t."sot_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'SolicitudTransfusion' modelo, 'unidadAsignada' relacion, count(*)::bigint registros FROM "solicitudes_transfusion" t
JOIN "unidades_sangre" p ON p."uds_id"=t."sot_unidad_asignada_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'NotificacionEpidemiologica' modelo, 'persona' relacion, count(*)::bigint registros FROM "notificaciones_epidemiologicas" t
JOIN "personas" p ON p."per_id"=t."noe_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'NotificacionEpidemiologica' modelo, 'medico' relacion, count(*)::bigint registros FROM "notificaciones_epidemiologicas" t
JOIN "medicos" p ON p."mdc_id"=t."noe_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ConsentimientoProcedimiento' modelo, 'persona' relacion, count(*)::bigint registros FROM "consentimientos_procedimiento" t
JOIN "personas" p ON p."per_id"=t."cop_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'ConsentimientoProcedimiento' modelo, 'medico' relacion, count(*)::bigint registros FROM "consentimientos_procedimiento" t
JOIN "medicos" p ON p."mdc_id"=t."cop_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FichaGinecologica' modelo, 'persona' relacion, count(*)::bigint registros FROM "fichas_ginecologicas" t
JOIN "personas" p ON p."per_id"=t."fgi_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'FichaGinecologica' modelo, 'reserva' relacion, count(*)::bigint registros FROM "fichas_ginecologicas" t
JOIN "reservas" p ON p."rsr_id"=t."fgi_reserva_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FichaGinecologica' modelo, 'notaConsulta' relacion, count(*)::bigint registros FROM "fichas_ginecologicas" t
JOIN "notas_consulta" p ON p."ntc_id"=t."fgi_nota_consulta_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FichaObstetrica' modelo, 'persona' relacion, count(*)::bigint registros FROM "fichas_obstetricas" t
JOIN "personas" p ON p."per_id"=t."fob_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'FichaObstetrica' modelo, 'reserva' relacion, count(*)::bigint registros FROM "fichas_obstetricas" t
JOIN "reservas" p ON p."rsr_id"=t."fob_reserva_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FichaObstetrica' modelo, 'notaConsulta' relacion, count(*)::bigint registros FROM "fichas_obstetricas" t
JOIN "notas_consulta" p ON p."ntc_id"=t."fob_nota_consulta_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FichaPediatrica' modelo, 'persona' relacion, count(*)::bigint registros FROM "fichas_pediatricas" t
JOIN "personas" p ON p."per_id"=t."fpe_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'FichaPediatrica' modelo, 'reserva' relacion, count(*)::bigint registros FROM "fichas_pediatricas" t
JOIN "reservas" p ON p."rsr_id"=t."fpe_reserva_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FichaPediatrica' modelo, 'notaConsulta' relacion, count(*)::bigint registros FROM "fichas_pediatricas" t
JOIN "notas_consulta" p ON p."ntc_id"=t."fpe_nota_consulta_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FichaOftalmologica' modelo, 'persona' relacion, count(*)::bigint registros FROM "fichas_oftalmologicas" t
JOIN "personas" p ON p."per_id"=t."fof_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'FichaOftalmologica' modelo, 'reserva' relacion, count(*)::bigint registros FROM "fichas_oftalmologicas" t
JOIN "reservas" p ON p."rsr_id"=t."fof_reserva_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FichaOftalmologica' modelo, 'notaConsulta' relacion, count(*)::bigint registros FROM "fichas_oftalmologicas" t
JOIN "notas_consulta" p ON p."ntc_id"=t."fof_nota_consulta_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'LoteAlmacen' modelo, 'almacen' relacion, count(*)::bigint registros FROM "lotes_almacen" t
JOIN "almacenes" p ON p."alm_id"=t."lta_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'MovimientoAlmacen' modelo, 'almacen' relacion, count(*)::bigint registros FROM "movimientos_almacen" t
JOIN "almacenes" p ON p."alm_id"=t."mva_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'MovimientoAlmacen' modelo, 'lote' relacion, count(*)::bigint registros FROM "movimientos_almacen" t
JOIN "lotes_almacen" p ON p."lta_id"=t."mva_lote_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'TransferenciaCabecera' modelo, 'origen' relacion, count(*)::bigint registros FROM "transferencias_cabecera" t
JOIN "almacenes" p ON p."alm_id"=t."trc_almacen_origen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'TransferenciaCabecera' modelo, 'destino' relacion, count(*)::bigint registros FROM "transferencias_cabecera" t
JOIN "almacenes" p ON p."alm_id"=t."trc_almacen_destino_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'TransferenciaDetalle' modelo, 'cabecera' relacion, count(*)::bigint registros FROM "transferencias_detalle" t
JOIN "transferencias_cabecera" p ON p."trc_id"=t."trt_cabecera_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'BajaCabecera' modelo, 'almacen' relacion, count(*)::bigint registros FROM "bajas_cabecera" t
JOIN "almacenes" p ON p."alm_id"=t."baj_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'BajaDetalle' modelo, 'cabecera' relacion, count(*)::bigint registros FROM "bajas_detalle" t
JOIN "bajas_cabecera" p ON p."baj_id"=t."bjd_cabecera_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'BajaDetalle' modelo, 'lote' relacion, count(*)::bigint registros FROM "bajas_detalle" t
JOIN "lotes_almacen" p ON p."lta_id"=t."bjd_lote_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'StockMinimoAlmacen' modelo, 'almacen' relacion, count(*)::bigint registros FROM "stock_minimo_almacen" t
JOIN "almacenes" p ON p."alm_id"=t."smn_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FarmadocMovimiento' modelo, 'sucursal' relacion, count(*)::bigint registros FROM "farmadoc_movimientos" t
JOIN "farmadoc_sucursales" p ON p."fds_id"=t."fdm_sucursal_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'FarmadocMovimientoLinea' modelo, 'movimiento' relacion, count(*)::bigint registros FROM "farmadoc_movimiento_lineas" t
JOIN "farmadoc_movimientos" p ON p."fdm_id"=t."fdl_movimiento_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CafPromocion' modelo, 'articulo' relacion, count(*)::bigint registros FROM "caf_promociones" t
JOIN "caf_articulos" p ON p."art_id"=t."prm_articulo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CafVenta' modelo, 'cliente' relacion, count(*)::bigint registros FROM "caf_ventas" t
JOIN "caf_clientes" p ON p."cli_id"=t."vnt_cliente_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CafVenta' modelo, 'caja' relacion, count(*)::bigint registros FROM "caf_ventas" t
JOIN "caf_cajas" p ON p."cja_id"=t."vnt_caja_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CafVenta' modelo, 'promocion' relacion, count(*)::bigint registros FROM "caf_ventas" t
JOIN "caf_promociones" p ON p."prm_id"=t."vnt_promocion_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CafDetalleVenta' modelo, 'articulo' relacion, count(*)::bigint registros FROM "caf_detalle_ventas" t
JOIN "caf_articulos" p ON p."art_id"=t."dtv_articulo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CafDetalleVenta' modelo, 'venta' relacion, count(*)::bigint registros FROM "caf_detalle_ventas" t
JOIN "caf_ventas" p ON p."vnt_id"=t."dtv_venta_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CafMovimiento' modelo, 'articulo' relacion, count(*)::bigint registros FROM "caf_movimientos_inventario" t
JOIN "caf_articulos" p ON p."art_id"=t."mvi_articulo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ActivoCustodio' modelo, 'area' relacion, count(*)::bigint registros FROM "activos_custodios" t
JOIN "activos_areas" p ON p."aar_id"=t."cus_area_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ActivoFijo' modelo, 'zona' relacion, count(*)::bigint registros FROM "activos_fijos" t
JOIN "activos_zonas" p ON p."azn_id"=t."act_zona_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ActivoAsignacion' modelo, 'activo' relacion, count(*)::bigint registros FROM "activos_asignaciones" t
JOIN "activos_fijos" p ON p."act_id"=t."asg_activo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ActivoSalida' modelo, 'activo' relacion, count(*)::bigint registros FROM "activos_salidas" t
JOIN "activos_fijos" p ON p."act_id"=t."sld_activo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'NotaEnfermeria' modelo, 'persona' relacion, count(*)::bigint registros FROM "enfermeria_notas" t
JOIN "personas" p ON p."per_id"=t."nen_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'PlanCuidados' modelo, 'persona' relacion, count(*)::bigint registros FROM "enfermeria_planes_cuidado" t
JOIN "personas" p ON p."per_id"=t."plc_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'BalanceHidrico' modelo, 'persona' relacion, count(*)::bigint registros FROM "enfermeria_balance_hidrico" t
JOIN "personas" p ON p."per_id"=t."bhi_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'ValoracionEnfermeria' modelo, 'persona' relacion, count(*)::bigint registros FROM "enfermeria_valoraciones" t
JOIN "personas" p ON p."per_id"=t."ven_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'AdministracionMedicamento' modelo, 'persona' relacion, count(*)::bigint registros FROM "enfermeria_administraciones" t
JOIN "personas" p ON p."per_id"=t."adm_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'AdministracionMedicamento' modelo, 'itemPrescripcion' relacion, count(*)::bigint registros FROM "enfermeria_administraciones" t
JOIN "prescripcion_items" p ON p."id"=t."adm_item_prescripcion_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'DetallePedidoEnfermeria' modelo, 'pedido' relacion, count(*)::bigint registros FROM "enfermeria_pedidos_detalle" t
JOIN "enfermeria_pedidos" p ON p."pen_id"=t."dpe_pedido_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'InventarioFisicoCabecera' modelo, 'almacen' relacion, count(*)::bigint registros FROM "inventarios_fisicos_cabecera" t
JOIN "almacenes" p ON p."alm_id"=t."ifc_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'InventarioFisicoDetalle' modelo, 'cabecera' relacion, count(*)::bigint registros FROM "inventarios_fisicos_detalle" t
JOIN "inventarios_fisicos_cabecera" p ON p."ifc_id"=t."ifd_cabecera_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'InventarioFisicoDetalle' modelo, 'lote' relacion, count(*)::bigint registros FROM "inventarios_fisicos_detalle" t
JOIN "lotes_almacen" p ON p."lta_id"=t."ifd_lote_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinIngreso' modelo, 'almacenRef' relacion, count(*)::bigint registros FROM "iin_ingresos" t
JOIN "iin_almacenes" p ON p."alm_id"=t."ing_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinLote' modelo, 'almacen' relacion, count(*)::bigint registros FROM "iin_lotes" t
JOIN "iin_almacenes" p ON p."alm_id"=t."lot_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinLote' modelo, 'ingreso' relacion, count(*)::bigint registros FROM "iin_lotes" t
JOIN "iin_ingresos" p ON p."ing_id"=t."lot_ingreso_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinLote' modelo, 'transferencia' relacion, count(*)::bigint registros FROM "iin_lotes" t
JOIN "iin_transferencias" p ON p."trf_id"=t."lot_transferencia_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinSalida' modelo, 'almacenRef' relacion, count(*)::bigint registros FROM "iin_salidas" t
JOIN "iin_almacenes" p ON p."alm_id"=t."sal_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinSalidaDetalle' modelo, 'salida' relacion, count(*)::bigint registros FROM "iin_salida_detalles" t
JOIN "iin_salidas" p ON p."sal_id"=t."sdt_salida_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinSalidaDetalle' modelo, 'lote' relacion, count(*)::bigint registros FROM "iin_salida_detalles" t
JOIN "iin_lotes" p ON p."lot_id"=t."sdt_lote_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinCierreDetalle' modelo, 'cierre' relacion, count(*)::bigint registros FROM "iin_cierre_detalles" t
JOIN "iin_cierres" p ON p."cie_id"=t."cid_cierre_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinAjuste' modelo, 'lote' relacion, count(*)::bigint registros FROM "iin_ajustes" t
JOIN "iin_lotes" p ON p."lot_id"=t."aju_lote_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinStockMinimo' modelo, 'almacen' relacion, count(*)::bigint registros FROM "iin_stock_minimos" t
JOIN "iin_almacenes" p ON p."alm_id"=t."smi_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinUsuarioAlmacen' modelo, 'almacen' relacion, count(*)::bigint registros FROM "iin_usuario_almacenes" t
JOIN "iin_almacenes" p ON p."alm_id"=t."ual_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinTransferencia' modelo, 'origen' relacion, count(*)::bigint registros FROM "iin_transferencias" t
JOIN "iin_almacenes" p ON p."alm_id"=t."trf_origen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinTransferencia' modelo, 'destino' relacion, count(*)::bigint registros FROM "iin_transferencias" t
JOIN "iin_almacenes" p ON p."alm_id"=t."trf_destino_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinTransferenciaDetalle' modelo, 'transferencia' relacion, count(*)::bigint registros FROM "iin_transferencia_detalles" t
JOIN "iin_transferencias" p ON p."trf_id"=t."tdt_transferencia_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinTransferenciaDetalle' modelo, 'loteOrigen' relacion, count(*)::bigint registros FROM "iin_transferencia_detalles" t
JOIN "iin_lotes" p ON p."lot_id"=t."tdt_lote_origen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinTransferenciaDetalle' modelo, 'loteDestino' relacion, count(*)::bigint registros FROM "iin_transferencia_detalles" t
JOIN "iin_lotes" p ON p."lot_id"=t."tdt_lote_destino_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinReembolso' modelo, 'almacen' relacion, count(*)::bigint registros FROM "iin_reembolsos" t
JOIN "iin_almacenes" p ON p."alm_id"=t."rmb_almacen_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'IinReembolsoDetalle' modelo, 'reembolso' relacion, count(*)::bigint registros FROM "iin_reembolso_detalles" t
JOIN "iin_reembolsos" p ON p."rmb_id"=t."rbd_reembolso_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'AlergiaPaciente' modelo, 'persona' relacion, count(*)::bigint registros FROM "alergias_paciente" t
JOIN "personas" p ON p."per_id"=t."alg_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'AntecedentePaciente' modelo, 'persona' relacion, count(*)::bigint registros FROM "antecedentes_paciente" t
JOIN "personas" p ON p."per_id"=t."ant_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'ContratoPersonal' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_contratos" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."cpe_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'AsistenciaPersonal' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_asistencias" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."asp_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'SaldoVacacionPersonal' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_saldos_vacacion" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."svp_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'SolicitudVacacionPersonal' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_solicitudes_vacacion" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."svp_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RrhhEmpleadoSupervisor' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_empleado_supervisores" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."res_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RrhhEmpleadoSupervisor' modelo, 'supervisor' relacion, count(*)::bigint registros FROM "rrhh_empleado_supervisores" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."res_supervisor_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RrhhDocumentoEmpleado' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_empleado_documentos" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."edo_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RrhhExpediente' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_expedientes" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."rxe_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RrhhPermiso' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_permisos" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."rpe_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RrhhCertificadoCit' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_certificados_cit" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."rct_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RrhhAdendaConsultoria' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_adendas_consultoria" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."rac_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RrhhAdendaConsultoria' modelo, 'contrato' relacion, count(*)::bigint registros FROM "rrhh_adendas_consultoria" t
JOIN "rrhh_contratos" p ON p."cpe_id"=t."rac_contrato_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RrhhInformeConsultoria' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_informes_consultoria" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."ric_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RrhhDeclaracionJurada' modelo, 'empleado' relacion, count(*)::bigint registros FROM "rrhh_declaraciones_juradas" t
JOIN "rrhh_empleados" p ON p."pem_id"=t."rdj_empleado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'GrupoEnfermeria' modelo, 'supervisor' relacion, count(*)::bigint registros FROM "enfermeria_grupos" t
JOIN "enfermeras" p ON p."enf_id"=t."eng_supervisor_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'PuestoEnfermeria' modelo, 'grupo' relacion, count(*)::bigint registros FROM "enfermeria_puestos" t
JOIN "enfermeria_grupos" p ON p."eng_id"=t."eps_grupo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'PuestoEnfermeria' modelo, 'personal' relacion, count(*)::bigint registros FROM "enfermeria_puestos" t
JOIN "enfermeras" p ON p."enf_id"=t."eps_personal_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RolTurnoEnfermeria' modelo, 'rol' relacion, count(*)::bigint registros FROM "enfermeria_rol_turnos" t
JOIN "enfermeria_roles_mensuales" p ON p."erm_id"=t."ert_rol_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RolTurnoEnfermeria' modelo, 'personal' relacion, count(*)::bigint registros FROM "enfermeria_rol_turnos" t
JOIN "enfermeras" p ON p."enf_id"=t."ert_personal_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RolTurnoEnfermeria' modelo, 'reemplazaA' relacion, count(*)::bigint registros FROM "enfermeria_rol_turnos" t
JOIN "enfermeras" p ON p."enf_id"=t."ert_reemplaza_a_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RolTurnoEnfermeria' modelo, 'grupo' relacion, count(*)::bigint registros FROM "enfermeria_rol_turnos" t
JOIN "enfermeria_grupos" p ON p."eng_id"=t."ert_grupo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'NovedadEnfermeria' modelo, 'personal' relacion, count(*)::bigint registros FROM "enfermeria_novedades" t
JOIN "enfermeras" p ON p."enf_id"=t."eno_personal_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RotacionEnfermeria' modelo, 'personal' relacion, count(*)::bigint registros FROM "enfermeria_rotaciones" t
JOIN "enfermeras" p ON p."enf_id"=t."erot_personal_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RotacionEnfermeria' modelo, 'origenGrupo' relacion, count(*)::bigint registros FROM "enfermeria_rotaciones" t
JOIN "enfermeria_grupos" p ON p."eng_id"=t."erot_origen_grupo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'RotacionEnfermeria' modelo, 'destinoGrupo' relacion, count(*)::bigint registros FROM "enfermeria_rotaciones" t
JOIN "enfermeria_grupos" p ON p."eng_id"=t."erot_destino_grupo_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'PermutaEnfermeria' modelo, 'turnoA' relacion, count(*)::bigint registros FROM "enfermeria_permutas" t
JOIN "enfermeria_rol_turnos" p ON p."ert_id"=t."ept_turno_a_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'PermutaEnfermeria' modelo, 'turnoB' relacion, count(*)::bigint registros FROM "enfermeria_permutas" t
JOIN "enfermeria_rol_turnos" p ON p."ert_id"=t."ept_turno_b_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ReporteInforme' modelo, 'informe' relacion, count(*)::bigint registros FROM "enfermeria_informe_reportes" t
JOIN "enfermeria_informes_diarios" p ON p."eid_id"=t."eir_informe_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ValorInforme' modelo, 'informe' relacion, count(*)::bigint registros FROM "enfermeria_informe_valores" t
JOIN "enfermeria_informes_diarios" p ON p."eid_id"=t."eiv_informe_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CertificadoIncapacidad' modelo, 'persona' relacion, count(*)::bigint registros FROM "certificados_incapacidad" t
JOIN "personas" p ON p."per_id"=t."cit_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'CertificadoIncapacidad' modelo, 'medico' relacion, count(*)::bigint registros FROM "certificados_incapacidad" t
JOIN "medicos" p ON p."mdc_id"=t."cit_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'TransicionIncapacidad' modelo, 'certificado' relacion, count(*)::bigint registros FROM "transiciones_incapacidad" t
JOIN "certificados_incapacidad" p ON p."cit_id"=t."tri_certificado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ObservacionIncapacidad' modelo, 'certificado' relacion, count(*)::bigint registros FROM "observaciones_incapacidad" t
JOIN "certificados_incapacidad" p ON p."cit_id"=t."obi_certificado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'AltaMedica' modelo, 'certificado' relacion, count(*)::bigint registros FROM "altas_medicas" t
JOIN "certificados_incapacidad" p ON p."cit_id"=t."alm_certificado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'AltaMedica' modelo, 'medico' relacion, count(*)::bigint registros FROM "altas_medicas" t
JOIN "medicos" p ON p."mdc_id"=t."alm_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CalculoSubsidio' modelo, 'certificado' relacion, count(*)::bigint registros FROM "calculos_subsidio" t
JOIN "certificados_incapacidad" p ON p."cit_id"=t."csu_certificado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'CalculoSubsidio' modelo, 'reemplazadoPor' relacion, count(*)::bigint registros FROM "calculos_subsidio" t
JOIN "calculos_subsidio" p ON p."csu_id"=t."csu_reemplazado_por_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'AusenciaLaboral' modelo, 'certificado' relacion, count(*)::bigint registros FROM "ausencias_laborales" t
JOIN "certificados_incapacidad" p ON p."cit_id"=t."aul_certificado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'PagoSubsidio' modelo, 'certificado' relacion, count(*)::bigint registros FROM "pagos_subsidio" t
JOIN "certificados_incapacidad" p ON p."cit_id"=t."psu_certificado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'PagoSubsidio' modelo, 'calculo' relacion, count(*)::bigint registros FROM "pagos_subsidio" t
JOIN "calculos_subsidio" p ON p."csu_id"=t."psu_calculo_subsidio_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'PagoSubsidio' modelo, 'planilla' relacion, count(*)::bigint registros FROM "pagos_subsidio" t
JOIN "planillas_cotizacion" p ON p."plc_id"=t."psu_planilla_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'SolicitudReconocimiento' modelo, 'certificado' relacion, count(*)::bigint registros FROM "solicitudes_reconocimiento" t
JOIN "certificados_incapacidad" p ON p."cit_id"=t."sre_certificado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'SolicitudReconocimiento' modelo, 'pago' relacion, count(*)::bigint registros FROM "solicitudes_reconocimiento" t
JOIN "pagos_subsidio" p ON p."psu_id"=t."sre_pago_subsidio_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'ObservacionReconocimiento' modelo, 'solicitud' relacion, count(*)::bigint registros FROM "observaciones_reconocimiento" t
JOIN "solicitudes_reconocimiento" p ON p."sre_id"=t."obr_solicitud_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Compensacion' modelo, 'solicitud' relacion, count(*)::bigint registros FROM "compensaciones" t
JOIN "solicitudes_reconocimiento" p ON p."sre_id"=t."cmp_solicitud_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Compensacion' modelo, 'planilla' relacion, count(*)::bigint registros FROM "compensaciones" t
JOIN "planillas_cotizacion" p ON p."plc_id"=t."cmp_planilla_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Formulario' modelo, 'certificado' relacion, count(*)::bigint registros FROM "formularios" t
JOIN "certificados_incapacidad" p ON p."cit_id"=t."frm_certificado_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'Formulario' modelo, 'medico' relacion, count(*)::bigint registros FROM "formularios" t
JOIN "medicos" p ON p."mdc_id"=t."frm_medico_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'MovimientoFormulario' modelo, 'formulario' relacion, count(*)::bigint registros FROM "movimientos_formulario" t
JOIN "formularios" p ON p."frm_id"=t."mfr_formulario_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'DetalleLoteDesvinculacion' modelo, 'persona' relacion, count(*)::bigint registros FROM "detalles_lote_desvinculacion" t
JOIN "personas" p ON p."per_id"=t."dld_persona_id"
WHERE t."sede_establecimiento_id" <> p."per_establecimiento_id"
UNION ALL
SELECT 'DetalleLoteDesvinculacion' modelo, 'lote' relacion, count(*)::bigint registros FROM "detalles_lote_desvinculacion" t
JOIN "lotes_desvinculacion" p ON p."ldv_id"=t."dld_lote_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id"
UNION ALL
SELECT 'AccesoApi' modelo, 'token' relacion, count(*)::bigint registros FROM "accesos_api" t
JOIN "api_tokens" p ON p."atk_id"=t."aac_token_id"
WHERE t."sede_establecimiento_id" <> p."sede_establecimiento_id") conflictos WHERE registros > 0 ORDER BY modelo, relacion;
SELECT z.azn_nombre AS zona, e.stb_nombre AS sede, count(a.act_id) AS activos
 FROM activos_zonas z JOIN establecimientos e ON e.stb_id=z.sede_establecimiento_id
 LEFT JOIN activos_fijos a ON a.act_zona_id=z.azn_id GROUP BY z.azn_nombre,e.stb_nombre ORDER BY z.azn_nombre;


-- FASE 02_solo_hospital.sql
-- INTEGRA: CATALOGO DEL HOSPITAL DE OBRAJES
-- Ejecutar completo en Query Tool, en la base destino correcta y con respaldo previo.
-- SOLO en el servidor hospitalario. NO ejecutar en principal ni desarrollo.
-- Cambia catalogos activos. No elimina ni filtra pacientes, usuarios o movimientos.
-- No implementa sincronizacion ni aislamiento de datos entre servidores.
-- Transacción exterior del paquete hospitalario.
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

-- Se confirma al finalizar todas las fases.
-- Resultado esperado: 1 establecimientos y 1 sucursales activas.
SELECT current_database() AS base_aplicada, stb_id, stb_nombre, stb_estado
  FROM public.establecimientos WHERE stb_estado = 'activo' ORDER BY stb_nombre;
SELECT fds_id, fds_nombre, fds_activo FROM public.farmadoc_sucursales
  WHERE fds_activo ORDER BY fds_nombre;


-- La copia pudo conservar la configuración del central: desactivarla aquí.
CREATE TABLE IF NOT EXISTS public.integra_configuracion_servidor (
  id smallint PRIMARY KEY CHECK (id = 1),
  nombre text NOT NULL DEFAULT 'Servidor principal',
  perfil text NOT NULL CHECK (perfil IN ('principal', 'sucursal')),
  habilitado boolean NOT NULL DEFAULT false,
  base_datos text NOT NULL,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.integra_configuracion_servidor
 (id, nombre, perfil, habilitado, base_datos, actualizado_en)
VALUES (1, 'Hospital de Obrajes', 'sucursal', false, current_database(), now())
ON CONFLICT (id) DO UPDATE SET nombre=EXCLUDED.nombre, perfil=EXCLUDED.perfil,
 habilitado=EXCLUDED.habilitado, base_datos=EXCLUDED.base_datos, actualizado_en=now();

DO $comprobar_hospital$
BEGIN
 IF (SELECT count(*) FROM establecimientos WHERE stb_estado='activo') <> 1 OR
    NOT EXISTS (SELECT 1 FROM establecimientos WHERE stb_estado='activo' AND
      stb_nombre='Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.') THEN
  RAISE EXCEPTION 'El catálogo final no quedó limitado al hospital; se revierte todo';
 END IF;
 IF (SELECT count(*) FROM farmadoc_sucursales WHERE fds_activo) <> 1 THEN
  RAISE EXCEPTION 'Farmacia no quedó con una sucursal activa; se revierte todo';
 END IF;
END $comprobar_hospital$;
COMMIT;
SELECT stb_id, stb_nombre, stb_estado FROM establecimientos WHERE stb_estado='activo';
SELECT nombre, perfil, habilitado FROM public.integra_configuracion_servidor WHERE id=1;
