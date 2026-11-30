-- Integridad del padrón: el complemento es parte del documento y puede
-- diferenciar a dos personas. La restricción Prisma existente ya protege el
-- caso con complemento; este índice cubre el hueco de PostgreSQL con NULL,
-- para que el mismo documento sin complemento no se registre dos veces.
CREATE UNIQUE INDEX "personas_documento_sin_complemento_unico"
  ON "personas" ("per_tipo_documento", "per_numero_documento")
  WHERE "per_numero_documento" IS NOT NULL
    AND btrim("per_numero_documento") <> ''
    AND "per_complemento" IS NULL;

-- Una sola afiliación abierta por persona. Las filas cerradas conservan el
-- historial completo, pero un doble clic no puede abrir dos coberturas.
CREATE UNIQUE INDEX "afiliaciones_persona_vigente_unica"
  ON "afiliaciones" ("afl_persona_id")
  WHERE "afl_fecha_fin" IS NULL;
