-- AlterTable
ALTER TABLE "interconsultas" ADD COLUMN     "itc_medico_id" INTEGER;

-- AlterTable
ALTER TABLE "postoperatorio" ADD COLUMN     "pop_cirujano_id" INTEGER;

-- AlterTable
ALTER TABLE "programacion_quirurgica" ADD COLUMN     "crg_cirujano_id" INTEGER;

-- AlterTable
ALTER TABLE "resultados_lab" ADD COLUMN     "rsl_medico_id" INTEGER;

-- AlterTable
ALTER TABLE "solicitudes_imagen" ADD COLUMN     "sim_medico_id" INTEGER;

-- AlterTable
ALTER TABLE "solicitudes_lab" ADD COLUMN     "sol_medico_id" INTEGER;
