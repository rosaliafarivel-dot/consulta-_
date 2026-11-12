-- Integridad del padrón: el complemento no convierte un mismo documento en
-- otra persona. Se admite número NULL para recién nacidos sin documento.
CREATE UNIQUE INDEX "personas_tipo_documento_numero_unico"
  ON "personas" ("per_tipo_documento", "per_numero_documento")
  WHERE "per_numero_documento" IS NOT NULL AND btrim("per_numero_documento") <> '';

-- Una sola afiliación abierta por persona. Las filas cerradas conservan el
-- historial completo, pero un doble clic no puede abrir dos coberturas.
CREATE UNIQUE INDEX "afiliaciones_persona_vigente_unica"
  ON "afiliaciones" ("afl_persona_id")
  WHERE "afl_fecha_fin" IS NULL;
