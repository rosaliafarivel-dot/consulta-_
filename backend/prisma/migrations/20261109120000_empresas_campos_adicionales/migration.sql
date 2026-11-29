-- Empresas: fecha de constitución, SEPREC, contacto del representante legal y
-- estado alta / baja / baja temporal. Es aditiva: no borra columnas ni filas.
ALTER TABLE "empresas"
  ADD COLUMN IF NOT EXISTS "mpr_fecha_constitucion" DATE,
  ADD COLUMN IF NOT EXISTS "mpr_seprec" TEXT,
  ADD COLUMN IF NOT EXISTS "mpr_telefono_representante" TEXT,
  ADD COLUMN IF NOT EXISTS "mpr_correo_representante" TEXT;

-- El estado pasa de activo/inactivo a alta/baja/baja_temporal.
UPDATE "empresas" SET "mpr_estado" = 'alta' WHERE "mpr_estado" = 'activo';
UPDATE "empresas" SET "mpr_estado" = 'baja' WHERE "mpr_estado" = 'inactivo';
ALTER TABLE "empresas" ALTER COLUMN "mpr_estado" SET DEFAULT 'alta';
