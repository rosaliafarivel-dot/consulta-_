-- Registro común para la flota y GPS en todos los vehículos.
ALTER TABLE "vehiculos"
  ADD COLUMN "veh_ubicacion_lat" DOUBLE PRECISION,
  ADD COLUMN "veh_ubicacion_lng" DOUBLE PRECISION,
  ADD COLUMN "veh_ubicacion_actualizada_en" TIMESTAMP(3);

-- Enlace de la ficha asistencial de ambulancia al registro común de flota.
ALTER TABLE "ambulancias" ADD COLUMN "amb_vehiculo_id" INTEGER;
CREATE UNIQUE INDEX "ambulancias_amb_vehiculo_id_key" ON "ambulancias"("amb_vehiculo_id");
ALTER TABLE "ambulancias"
  ADD CONSTRAINT "ambulancias_amb_vehiculo_id_fkey"
  FOREIGN KEY ("amb_vehiculo_id") REFERENCES "vehiculos"("veh_id")
  ON DELETE SET NULL ON UPDATE CASCADE;
