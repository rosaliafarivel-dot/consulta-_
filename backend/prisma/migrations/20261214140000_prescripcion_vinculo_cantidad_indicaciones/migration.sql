-- AlterTable
ALTER TABLE "prescripciones"
  ADD COLUMN IF NOT EXISTS "prs_reserva_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "prs_nota_consulta_id" INTEGER;

CREATE INDEX IF NOT EXISTS "prescripciones_reserva_idx" ON "prescripciones"("prs_reserva_id");

-- AlterTable
ALTER TABLE "prescripcion_items"
  ADD COLUMN IF NOT EXISTS "itp_cantidad_total" TEXT,
  ADD COLUMN IF NOT EXISTS "itp_indicaciones" TEXT;
