-- AlterTable
ALTER TABLE "reservas" ADD COLUMN     "rsr_modalidad" TEXT NOT NULL DEFAULT 'presencial',
ADD COLUMN     "rsr_planificacion_id" INTEGER;

-- CreateTable
CREATE TABLE "planificaciones_medicas" (
    "pln_id" SERIAL NOT NULL,
    "pln_establecimiento_id" INTEGER NOT NULL,
    "pln_especialidad_id" INTEGER NOT NULL,
    "pln_consultorio_id" INTEGER NOT NULL,
    "pln_medico_id" INTEGER NOT NULL,
    "pln_fecha" DATE NOT NULL,
    "pln_hora_inicio" TEXT NOT NULL,
    "pln_hora_fin" TEXT NOT NULL,
    "pln_duracion_cita_minutos" INTEGER NOT NULL,
    "pln_cupos_presenciales" INTEGER NOT NULL,
    "pln_cupos_presenciales_ocupados" INTEGER NOT NULL DEFAULT 0,
    "pln_cupos_virtuales" INTEGER NOT NULL,
    "pln_cupos_virtuales_ocupados" INTEGER NOT NULL DEFAULT 0,
    "pln_estado" TEXT NOT NULL DEFAULT 'activo',
    "pln_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "planificaciones_medicas_pkey" PRIMARY KEY ("pln_id")
);

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_rsr_planificacion_id_fkey" FOREIGN KEY ("rsr_planificacion_id") REFERENCES "planificaciones_medicas"("pln_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planificaciones_medicas" ADD CONSTRAINT "planificaciones_medicas_pln_establecimiento_id_fkey" FOREIGN KEY ("pln_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planificaciones_medicas" ADD CONSTRAINT "planificaciones_medicas_pln_especialidad_id_fkey" FOREIGN KEY ("pln_especialidad_id") REFERENCES "especialidades"("spc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planificaciones_medicas" ADD CONSTRAINT "planificaciones_medicas_pln_consultorio_id_fkey" FOREIGN KEY ("pln_consultorio_id") REFERENCES "consultorios"("cns_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "planificaciones_medicas" ADD CONSTRAINT "planificaciones_medicas_pln_medico_id_fkey" FOREIGN KEY ("pln_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

