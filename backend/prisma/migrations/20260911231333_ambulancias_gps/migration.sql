-- AlterTable
ALTER TABLE "ambulancias" ADD COLUMN     "amb_ubicacion_actualizada_en" TIMESTAMP(3),
ADD COLUMN     "amb_ubicacion_lat" DOUBLE PRECISION,
ADD COLUMN     "amb_ubicacion_lng" DOUBLE PRECISION;
