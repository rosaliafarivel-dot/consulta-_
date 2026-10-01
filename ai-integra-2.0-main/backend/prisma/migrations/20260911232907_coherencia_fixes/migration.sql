-- AlterTable
ALTER TABLE "interconsultas" ADD COLUMN     "itc_reserva_id" INTEGER;

-- AlterTable
ALTER TABLE "pacientes_internados" ADD COLUMN     "ntr_cama_id" INTEGER,
ADD COLUMN     "ntr_fecha_alta" TIMESTAMP(3),
ADD COLUMN     "ntr_observacion_id" INTEGER,
ADD COLUMN     "ntr_triaje_id" INTEGER;

-- AlterTable
ALTER TABLE "pacientes_observacion" ADD COLUMN     "obs_triaje_id" INTEGER;

-- AlterTable
ALTER TABLE "solicitudes_alta" ADD COLUMN     "alt_condicion_egreso" TEXT,
ADD COLUMN     "alt_epicrisis" TEXT,
ADD COLUMN     "alt_fecha_procesada" TIMESTAMP(3),
ADD COLUMN     "alt_indicaciones" TEXT,
ADD COLUMN     "alt_paciente_id" INTEGER,
ADD COLUMN     "alt_tipo_alta" TEXT;
