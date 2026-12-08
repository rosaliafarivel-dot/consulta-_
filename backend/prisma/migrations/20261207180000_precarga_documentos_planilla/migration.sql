BEGIN;
ALTER TABLE ingresos_planilla_afiliacion
  ADD COLUMN ipa_tipo_documento TEXT NOT NULL DEFAULT 'CI',
  ADD COLUMN ipa_campos JSONB,
  ALTER COLUMN ipa_numero_documento TYPE VARCHAR(40),
  DROP CONSTRAINT ingresos_planilla_afiliacion_pkey;
ALTER TABLE ingresos_planilla_afiliacion ADD PRIMARY KEY
  (sede_establecimiento_id, ipa_empresa_id, ipa_tipo_documento, ipa_numero_documento, ipa_complemento);

-- Las cargas detalladas anteriores guardan el tipo canónico en su referencia.
INSERT INTO ingresos_planilla_afiliacion
  (sede_establecimiento_id, ipa_empresa_id, ipa_tipo_documento, ipa_numero_documento,
   ipa_complemento, ipa_referencia, ipa_nombre_completo, ipa_campos, ipa_actualizado_en)
SELECT c.sede_establecimiento_id, c.empresa_id, split_part(f->>'id', ':', 1),
       upper(f->'campos'->>1), upper(f->'campos'->>2), f->>'id', f->>'nombre', f->'campos', c.actualizado_en
FROM cargas_planilla_afiliacion c CROSS JOIN LATERAL jsonb_array_elements(c.filas) f
WHERE jsonb_array_length(f->'campos') = 17
ON CONFLICT (sede_establecimiento_id, ipa_empresa_id, ipa_tipo_documento, ipa_numero_documento, ipa_complemento)
DO UPDATE SET ipa_campos = EXCLUDED.ipa_campos;
COMMIT;
