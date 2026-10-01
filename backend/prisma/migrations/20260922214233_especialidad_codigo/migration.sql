-- AlterTable
ALTER TABLE "especialidades" ADD COLUMN     "spc_codigo" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "especialidades_spc_codigo_key" ON "especialidades"("spc_codigo");


-- Backfill: las filas existentes quedan sin código, así que se asigna por nombre.
UPDATE "especialidades" SET "spc_codigo" = 'ODO'  WHERE "spc_nombre" = 'Odontología'      AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'MG'   WHERE "spc_nombre" = 'Medicina General' AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'PED'  WHERE "spc_nombre" = 'Pediatría'        AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'GIN'  WHERE "spc_nombre" = 'Ginecología'      AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'CAR'  WHERE "spc_nombre" = 'Cardiología'      AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'NEU'  WHERE "spc_nombre" = 'Neurología'       AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'TRA'  WHERE "spc_nombre" = 'Traumatología'    AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'OFT'  WHERE "spc_nombre" = 'Oftalmología'     AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'DER'  WHERE "spc_nombre" = 'Dermatología'     AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'END'  WHERE "spc_nombre" = 'Endocrinología'   AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'NEF'  WHERE "spc_nombre" = 'Nefrología'       AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'ONC'  WHERE "spc_nombre" = 'Oncología'        AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'CIR'  WHERE "spc_nombre" = 'Cirugía General'  AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'MF'   WHERE "spc_nombre" = 'Medicina Familiar' AND "spc_codigo" IS NULL;
UPDATE "especialidades" SET "spc_codigo" = 'OBS'  WHERE "spc_nombre" = 'Obstetricia'      AND "spc_codigo" IS NULL;
