const fs = require('fs');
const path = require('path');
const catalogo = require('../config/sedes-institucionales.json');
const alias = require('../config/alias-sedes-afiliacion.json');

const normalizar = valor => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');

function equivalencias() {
  const vistos = new Map();
  return catalogo.sedes.map(sede => {
    const claves = [...new Set([sede.nombre, sede.codigo, ...(alias[sede.codigo] || [])].map(normalizar))];
    for (const clave of claves) {
      if (vistos.has(clave) && vistos.get(clave) !== sede.codigo) throw new Error('Alias ambiguo: ' + clave);
      vistos.set(clave, sede.codigo);
    }
    return { codigo: sede.codigo, nombre: sede.nombre, claves };
  });
}

function generarSql() {
  const estructura = fs.readFileSync(path.join(__dirname, '..', 'prisma', 'migrations',
    '20261118140000_personas_sede', 'migration.sql'), 'utf8');
  const json = JSON.stringify(equivalencias()).replace(/'/g, "''");
  return `-- INTEGRA: asignar afiliados a su sede. Principal y desarrollo, con respaldo previo.
-- Requiere 01_principal_y_desarrollo.sql actualizado (${catalogo.sedes.length} sedes activas).
-- Sin regional o texto no reconocido: Oficina Nacional, por indicacion del usuario.
-- Conserva asignaciones ya existentes; no elimina personas ni modifica su identidad.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';
SET LOCAL search_path = public, pg_catalog;
${estructura}
LOCK TABLE personas, afiliaciones, relaciones_familiares, padron_legado IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE equivalencias_afiliacion ON COMMIT DROP AS
  SELECT s->>'codigo' AS codigo, s->>'nombre' AS nombre, s->'claves' AS claves
  FROM jsonb_array_elements('${json}'::jsonb) s;

DO $verificar$ BEGIN
  IF EXISTS (SELECT 1 FROM equivalencias_afiliacion e WHERE
    (SELECT count(*) FROM establecimientos s WHERE s.stb_nombre = e.nombre AND s.stb_estado = 'activo') <> 1) THEN
    RAISE EXCEPTION 'Prepare primero las ${catalogo.sedes.length} sedes con 01_principal_y_desarrollo.sql. Este archivo no se aplica al perfil hospitalario.';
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
`;
}

if (require.main === module) {
  const destino = path.join(__dirname, '..', '..', 'deploy', 'sedes', '03_afiliados_por_sede.sql');
  fs.writeFileSync(destino, generarSql(), 'utf8');
  console.log('03_afiliados_por_sede.sql');
}
module.exports = { normalizar, equivalencias, generarSql };
