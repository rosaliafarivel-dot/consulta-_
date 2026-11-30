-- Admite turnos semanales existentes y salidas agendadas para una fecha concreta.
ALTER TABLE "ambulancia_programacion"
  ADD COLUMN "apg_fecha" DATE,
  ADD COLUMN "apg_destino" TEXT,
  ADD COLUMN "apg_motivo" TEXT;

CREATE INDEX "ambulancia_programacion_apg_fecha_idx"
  ON "ambulancia_programacion"("apg_fecha");
