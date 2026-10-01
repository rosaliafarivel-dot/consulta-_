-- AlterTable
ALTER TABLE "informes_imagen" ADD COLUMN     "inf_solicitud_id" INTEGER;

-- AlterTable
ALTER TABLE "programacion_imagen" ADD COLUMN     "pim_solicitud_id" INTEGER;

-- AlterTable
ALTER TABLE "reacciones_adversas" ADD COLUMN     "rva_prescripcion_id" INTEGER;

-- AlterTable
ALTER TABLE "resultados_lab" ADD COLUMN     "rsl_solicitud_id" INTEGER;
