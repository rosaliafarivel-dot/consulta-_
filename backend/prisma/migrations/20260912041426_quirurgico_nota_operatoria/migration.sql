-- AlterTable
ALTER TABLE "programacion_quirurgica" ADD COLUMN     "crg_nota_anestesia" TEXT,
ADD COLUMN     "crg_nota_duracion_min" INTEGER,
ADD COLUMN     "crg_nota_hallazgos" TEXT,
ADD COLUMN     "crg_nota_incidentes" TEXT,
ADD COLUMN     "crg_nota_registrada" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "crg_nota_tecnica" TEXT;

-- AlterTable
ALTER TABLE "triaje" ADD COLUMN     "trj_diagnostico_id" INTEGER,
ADD COLUMN     "trj_estado_egreso" TEXT,
ADD COLUMN     "trj_observaciones" TEXT,
ADD COLUMN     "trj_procedimientos" TEXT;
