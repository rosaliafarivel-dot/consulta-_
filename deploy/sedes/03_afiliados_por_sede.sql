-- INTEGRA: asignar afiliados a su sede. Principal y desarrollo, con respaldo previo.
-- Requiere 01_principal_y_desarrollo.sql actualizado (16 sedes activas).
-- Sin regional o texto no reconocido: Oficina Nacional, por indicacion del usuario.
-- Conserva asignaciones ya existentes; no elimina personas ni modifica su identidad.
BEGIN;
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
COMMIT;

SELECT s.stb_nombre AS sede, count(*) AS personas FROM personas p
  JOIN establecimientos s ON s.stb_id = p.per_establecimiento_id GROUP BY s.stb_nombre ORDER BY s.stb_nombre;
