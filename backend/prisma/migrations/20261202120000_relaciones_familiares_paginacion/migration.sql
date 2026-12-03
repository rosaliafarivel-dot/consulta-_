CREATE INDEX IF NOT EXISTS "relaciones_familiares_sede_fecha_inicio_id_idx"
  ON "relaciones_familiares" ("sede_establecimiento_id", "rlf_fecha_inicio", "rlf_id");

CREATE INDEX IF NOT EXISTS "relaciones_familiares_sede_estado_fecha_inicio_id_idx"
  ON "relaciones_familiares" ("sede_establecimiento_id", "rlf_estado", "rlf_fecha_inicio", "rlf_id");
