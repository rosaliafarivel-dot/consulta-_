-- Additive migration: portal_carga_inicial_afiliacion
-- Registra la marca de carga inicial única de afiliación masiva por empleador
-- sin alterar las tablas existentes de INTEGRA (empresas, personas, afiliaciones).

CREATE TABLE IF NOT EXISTS "portal_carga_inicial_afiliacion" (
  "id"               SERIAL PRIMARY KEY,
  "empresa_id"       INTEGER NOT NULL,
  "numero_patronal"  TEXT,
  "tipo_empleador"   TEXT NOT NULL,
  "total_procesados" INTEGER NOT NULL,
  "total_creados"    INTEGER NOT NULL,
  "total_vinculados" INTEGER NOT NULL,
  "nombre_archivo"   TEXT,
  "usuario"          TEXT,
  "metadatos"        JSONB,
  "completado_en"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "portal_carga_inicial_afiliacion_empresa_id_key" UNIQUE ("empresa_id"),
  CONSTRAINT "portal_carga_inicial_afiliacion_empresa_id_fkey"
    FOREIGN KEY ("empresa_id")
    REFERENCES "empresas"("mpr_id")
    ON DELETE RESTRICT
    ON UPDATE CASCADE
);
