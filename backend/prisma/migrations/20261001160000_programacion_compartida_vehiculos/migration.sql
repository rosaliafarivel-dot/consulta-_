-- Extiende la programación semanal a todo vehículo. Los horarios de ambulancia
-- existentes se enlazan con el vehículo de flota equivalente y se conservan.
ALTER TABLE "ambulancia_programacion"
  ADD COLUMN "apg_vehiculo_id" INTEGER;

UPDATE "ambulancia_programacion" AS p
SET "apg_vehiculo_id" = a."amb_vehiculo_id"
FROM "ambulancias" AS a
WHERE p."apg_ambulancia_id" = a."amb_id"
  AND a."amb_vehiculo_id" IS NOT NULL;

ALTER TABLE "ambulancia_programacion"
  ALTER COLUMN "apg_ambulancia_id" DROP NOT NULL;

ALTER TABLE "ambulancia_programacion"
  ADD CONSTRAINT "ambulancia_programacion_apg_vehiculo_id_fkey"
  FOREIGN KEY ("apg_vehiculo_id") REFERENCES "vehiculos"("veh_id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "ambulancia_programacion_apg_vehiculo_id_idx"
  ON "ambulancia_programacion"("apg_vehiculo_id");
