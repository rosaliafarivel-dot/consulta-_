ALTER TABLE "reservas"
  ADD COLUMN "rsr_referencia_interconsulta_id" INTEGER;

CREATE UNIQUE INDEX "reservas_rsr_referencia_interconsulta_id_key"
  ON "reservas"("rsr_referencia_interconsulta_id");

ALTER TABLE "reservas"
  ADD CONSTRAINT "reservas_rsr_referencia_interconsulta_id_fkey"
  FOREIGN KEY ("rsr_referencia_interconsulta_id")
  REFERENCES "interconsultas"("itc_id")
  ON DELETE RESTRICT
  ON UPDATE CASCADE;

ALTER TABLE "fichaje_solicitudes_extra"
  ADD COLUMN "referencia_interconsulta_id" INTEGER;

CREATE UNIQUE INDEX "fichaje_solicitudes_extra_referencia_interconsulta_id_key"
  ON "fichaje_solicitudes_extra"("referencia_interconsulta_id");

ALTER TABLE "fichaje_solicitudes_extra"
  ADD CONSTRAINT "fichaje_solicitudes_extra_referencia_interconsulta_id_fkey"
  FOREIGN KEY ("referencia_interconsulta_id")
  REFERENCES "interconsultas"("itc_id")
  ON DELETE RESTRICT
  ON UPDATE CASCADE;
