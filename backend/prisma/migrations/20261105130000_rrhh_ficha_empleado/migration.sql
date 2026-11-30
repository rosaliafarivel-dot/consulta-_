-- Ficha integral del empleado. Es aditiva y conserva el padrón rrhh_empleados
-- ya existente, incluidos los registros que estaban cargados antes del módulo.
ALTER TABLE "rrhh_empleados"
  ADD COLUMN IF NOT EXISTS "pem_direccion" TEXT,
  ADD COLUMN IF NOT EXISTS "pem_localizacion" TEXT,
  ADD COLUMN IF NOT EXISTS "pem_regional_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "pem_tipo_contrato_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "pem_modalidad" TEXT,
  ADD COLUMN IF NOT EXISTS "pem_numero_contrato" TEXT,
  ADD COLUMN IF NOT EXISTS "pem_numero_item" TEXT,
  ADD COLUMN IF NOT EXISTS "pem_monto" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "pem_modalidad_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "pem_usuario_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "pem_id_origen" INTEGER;

CREATE INDEX IF NOT EXISTS "rrhh_empleados_pem_regional_id_idx" ON "rrhh_empleados"("pem_regional_id");
ALTER TABLE "rrhh_empleados" DROP CONSTRAINT IF EXISTS "rrhh_empleados_pem_regional_id_fkey";
ALTER TABLE "rrhh_empleados" ADD CONSTRAINT "rrhh_empleados_pem_regional_id_fkey"
  FOREIGN KEY ("pem_regional_id") REFERENCES "rrhh_regionales"("rrg_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "rrhh_empleados" DROP CONSTRAINT IF EXISTS "rrhh_empleados_pem_tipo_contrato_id_fkey";
ALTER TABLE "rrhh_empleados" ADD CONSTRAINT "rrhh_empleados_pem_tipo_contrato_id_fkey"
  FOREIGN KEY ("pem_tipo_contrato_id") REFERENCES "rrhh_tipos_contrato"("rtc_id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS "rrhh_empleados_pem_usuario_id_key" ON "rrhh_empleados"("pem_usuario_id");
CREATE UNIQUE INDEX IF NOT EXISTS "rrhh_empleados_pem_id_origen_key" ON "rrhh_empleados"("pem_id_origen");
ALTER TABLE "rrhh_empleados" ADD CONSTRAINT "rrhh_empleados_pem_usuario_id_fkey"
  FOREIGN KEY ("pem_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "rrhh_empleado_supervisores" (
  "res_empleado_id" INTEGER NOT NULL REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  "res_supervisor_id" INTEGER NOT NULL REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  "res_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rrhh_empleado_supervisores_pkey" PRIMARY KEY ("res_empleado_id", "res_supervisor_id"),
  CONSTRAINT "rrhh_empleado_supervisores_distintos" CHECK ("res_empleado_id" <> "res_supervisor_id")
);

CREATE TABLE IF NOT EXISTS "rrhh_empleado_documentos" (
  "edo_id" SERIAL PRIMARY KEY,
  "edo_empleado_id" INTEGER NOT NULL REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  "edo_tipo_documento_id" INTEGER NOT NULL REFERENCES "rrhh_tipos_documento"("rtd_id"),
  "edo_nombre_original" TEXT NOT NULL,
  "edo_ruta" TEXT NOT NULL,
  "edo_mime" TEXT,
  "edo_tamano" INTEGER,
  "edo_subido_por" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE SET NULL,
  "edo_subido_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "rrhh_empleado_documentos_edo_empleado_id_idx" ON "rrhh_empleado_documentos"("edo_empleado_id");
