BEGIN;

ALTER TABLE "empresas" ADD COLUMN "mpr_numero_patronal" TEXT;
CREATE UNIQUE INDEX "empresas_mpr_numero_patronal_key" ON "empresas" ("mpr_numero_patronal");

ALTER TABLE "reservas" DROP CONSTRAINT "reservas_rsr_planificacion_id_fkey";
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_rsr_planificacion_id_fkey"
  FOREIGN KEY ("rsr_planificacion_id") REFERENCES "planificaciones_medicas"("pln_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
