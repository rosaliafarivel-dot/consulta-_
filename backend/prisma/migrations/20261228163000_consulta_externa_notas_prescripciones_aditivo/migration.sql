-- Aditivo: columnas de Consulta Externa (observaciones en notas_consulta y vinculo/cantidad/indicaciones en prescripciones)

ALTER TABLE "notas_consulta"
  ADD COLUMN IF NOT EXISTS "ntc_observaciones" TEXT;

ALTER TABLE "prescripciones"
  ADD COLUMN IF NOT EXISTS "prs_reserva_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "prs_nota_consulta_id" INTEGER;

CREATE INDEX IF NOT EXISTS "prescripciones_reserva_idx" ON "prescripciones"("prs_reserva_id");

ALTER TABLE "prescripcion_items"
  ADD COLUMN IF NOT EXISTS "itp_cantidad_total" TEXT,
  ADD COLUMN IF NOT EXISTS "itp_indicaciones" TEXT;
