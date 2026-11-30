-- Sólo lectura. No abre afiliaciones ni modifica documentos, personas o vínculos.
BEGIN TRANSACTION READ ONLY;
SELECT current_database() AS base, current_setting('server_version') AS postgres;

WITH maximos AS (
  SELECT 'personas' AS tabla, 'per_id' AS columna, max(per_id)::bigint AS maximo FROM public.personas
  UNION ALL SELECT 'relaciones_familiares', 'rlf_id', max(rlf_id)::bigint FROM public.relaciones_familiares
  UNION ALL SELECT 'documentos_respaldo', 'dcr_id', max(dcr_id)::bigint FROM public.documentos_respaldo
  UNION ALL SELECT 'auditoria_afiliacion', 'ada_id', max(ada_id)::bigint FROM public.auditoria_afiliacion
), secuencias AS (
  SELECT m.*, pg_get_serial_sequence(format('public.%I', tabla), columna)::regclass AS secuencia FROM maximos m
)
SELECT m.tabla, m.columna, m.maximo, s.last_value AS ultimo_contador,
  CASE WHEN s.last_value < m.maximo THEN 'Contador atrasado: revisar reparación 05'
       ELSE 'Sin atraso visible; si no fue llamado aún, revisar is_called' END AS revision
FROM secuencias m LEFT JOIN pg_sequences s ON to_regclass(format('%I.%I', s.schemaname, s.sequencename)) = m.secuencia;

-- Recuento por tipo/estado; no muestra nombres ni números de documento.
SELECT p.per_tipo_documento AS tipo, a.afl_estado AS estado,
  (a.afl_fecha_fin IS NULL) AS periodo_abierto, count(*) AS cantidad
FROM public.afiliaciones a JOIN public.personas p ON p.per_id = a.afl_persona_id
GROUP BY 1,2,3 ORDER BY 1,2,3;

SELECT count(*) AS afiliaciones_con_sede_distinta_a_persona
FROM public.afiliaciones a JOIN public.personas p ON p.per_id = a.afl_persona_id
WHERE a.sede_establecimiento_id IS DISTINCT FROM p.per_establecimiento_id;
COMMIT;
