-- AlterTable
ALTER TABLE "mdt_examenes" ADD COLUMN     "mde_datos" JSONB NOT NULL DEFAULT '{}',
ADD COLUMN     "mde_derivado" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "mde_derivado_id" INTEGER,
ADD COLUMN     "mde_entregado_a" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "mde_fecha_entrega" DATE,
ADD COLUMN     "mde_matricula" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "mde_nro_historia" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "mde_tipo_solicitud" TEXT,
ALTER COLUMN "mde_fecha_ingreso" DROP NOT NULL,
ALTER COLUMN "mde_fecha_programada" DROP NOT NULL,
ALTER COLUMN "mde_ficha" DROP NOT NULL,
ALTER COLUMN "mde_hora_cita" DROP NOT NULL;

-- CreateTable
CREATE TABLE "mdt_turnos" (
    "sede_establecimiento_id" INTEGER,
    "mdt_id" SERIAL NOT NULL,
    "mdt_fecha" DATE NOT NULL,
    "mdt_medico_id" INTEGER NOT NULL,
    "mdt_medico" TEXT NOT NULL,
    "mdt_ficha" INTEGER NOT NULL,
    "mdt_tipo" TEXT NOT NULL,
    "mdt_examen_id" INTEGER,
    "mdt_motivo" TEXT NOT NULL DEFAULT '',
    "mdt_anulado" BOOLEAN NOT NULL DEFAULT false,
    "mdt_completado" BOOLEAN NOT NULL DEFAULT false,
    "mdt_revisado_en" TIMESTAMP(3),
    "mdt_ausente" BOOLEAN NOT NULL DEFAULT false,
    "mdt_derivado" BOOLEAN NOT NULL DEFAULT false,
    "mdt_observacion" TEXT NOT NULL DEFAULT '',
    "mdt_creado_por" TEXT NOT NULL,
    "mdt_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mdt_turnos_pkey" PRIMARY KEY ("mdt_id")
);

-- CreateTable
CREATE TABLE "mdt_signos" (
    "sede_establecimiento_id" INTEGER,
    "mds_id" SERIAL NOT NULL,
    "mds_examen_id" INTEGER NOT NULL,
    "mds_fecha" DATE NOT NULL,
    "mds_peso" DECIMAL(5,2) NOT NULL,
    "mds_talla" DECIMAL(4,2) NOT NULL,
    "mds_imc" DECIMAL(5,2) NOT NULL,
    "mds_sistolica" INTEGER NOT NULL,
    "mds_diastolica" INTEGER NOT NULL,
    "mds_cardiaca" INTEGER NOT NULL,
    "mds_respiratoria" INTEGER NOT NULL,
    "mds_temperatura" DECIMAL(4,1) NOT NULL,
    "mds_saturacion" INTEGER NOT NULL,
    "mds_estado_civil" TEXT NOT NULL DEFAULT '',
    "mds_cargo" TEXT NOT NULL DEFAULT '',
    "mds_observaciones" TEXT NOT NULL DEFAULT '',
    "mds_registrado_por" TEXT NOT NULL,
    "mds_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mdt_signos_pkey" PRIMARY KEY ("mds_id")
);

-- CreateTable
CREATE TABLE "mdt_informes" (
    "sede_establecimiento_id" INTEGER,
    "mdi_id" SERIAL NOT NULL,
    "mdi_examen_id" INTEGER NOT NULL,
    "mdi_clase" TEXT NOT NULL,
    "mdi_fecha_estudio" DATE NOT NULL,
    "mdi_codigo" TEXT NOT NULL DEFAULT '',
    "mdi_datos" JSONB NOT NULL DEFAULT '{}',
    "mdi_informado_por" TEXT NOT NULL,
    "mdi_recibido" BOOLEAN NOT NULL DEFAULT false,
    "mdi_recibido_por" TEXT,
    "mdi_recibido_en" TIMESTAMP(3),
    "mdi_sin_informe" BOOLEAN NOT NULL DEFAULT false,
    "mdi_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mdt_informes_pkey" PRIMARY KEY ("mdi_id")
);

-- CreateTable
CREATE TABLE "mdt_certificados" (
    "sede_establecimiento_id" INTEGER,
    "mdx_id" SERIAL NOT NULL,
    "mdx_examen_id" INTEGER NOT NULL,
    "mdx_medico_id" INTEGER NOT NULL,
    "mdx_medico" TEXT NOT NULL,
    "mdx_especialidad" TEXT NOT NULL DEFAULT '',
    "mdx_fecha_examen" DATE NOT NULL,
    "mdx_conclusion" TEXT,
    "mdx_datos" JSONB NOT NULL DEFAULT '{}',
    "mdx_laborales" JSONB NOT NULL DEFAULT '[]',
    "mdx_diagnosticos" JSONB NOT NULL DEFAULT '[]',
    "mdx_finalizado" BOOLEAN NOT NULL DEFAULT false,
    "mdx_finalizado_en" TIMESTAMP(3),
    "mdx_guardado_por" TEXT NOT NULL,
    "mdx_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mdx_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mdt_certificados_pkey" PRIMARY KEY ("mdx_id")
);

-- CreateTable
CREATE TABLE "mdt_registros" (
    "sede_establecimiento_id" INTEGER,
    "mdr_id" SERIAL NOT NULL,
    "mdr_turno_id" INTEGER,
    "mdr_medico_id" INTEGER NOT NULL,
    "mdr_medico" TEXT NOT NULL,
    "mdr_fecha" DATE NOT NULL,
    "mdr_tipo" TEXT NOT NULL,
    "mdr_nro_cit" TEXT NOT NULL,
    "mdr_referencia" TEXT NOT NULL,
    "mdr_registrado_por" TEXT NOT NULL,
    "mdr_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mdt_registros_pkey" PRIMARY KEY ("mdr_id")
);

-- CreateIndex
CREATE INDEX "mdt_turnos_sede_fecha_idx" ON "mdt_turnos"("sede_establecimiento_id", "mdt_fecha");

-- CreateIndex
CREATE INDEX "mdt_turnos_examen_idx" ON "mdt_turnos"("mdt_examen_id");

-- CreateIndex
CREATE UNIQUE INDEX "mdt_signos_examen_key" ON "mdt_signos"("mds_examen_id");

-- CreateIndex
CREATE INDEX "mdt_informes_sede_clase_fecha_idx" ON "mdt_informes"("sede_establecimiento_id", "mdi_clase", "mdi_fecha_estudio");

-- CreateIndex
CREATE UNIQUE INDEX "mdt_informes_examen_clase_key" ON "mdt_informes"("mdi_examen_id", "mdi_clase");

-- CreateIndex
CREATE UNIQUE INDEX "mdt_certificados_examen_key" ON "mdt_certificados"("mdx_examen_id");

-- CreateIndex
CREATE INDEX "mdt_certificados_sede_fecha_idx" ON "mdt_certificados"("sede_establecimiento_id", "mdx_fecha_examen");

-- CreateIndex
CREATE UNIQUE INDEX "mdt_registros_turno_key" ON "mdt_registros"("mdr_turno_id");

-- CreateIndex
CREATE INDEX "mdt_registros_sede_fecha_idx" ON "mdt_registros"("sede_establecimiento_id", "mdr_fecha");

-- AddForeignKey
ALTER TABLE "mdt_turnos" ADD CONSTRAINT "mdt_turnos_mdt_examen_id_fkey" FOREIGN KEY ("mdt_examen_id") REFERENCES "mdt_examenes"("mde_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mdt_signos" ADD CONSTRAINT "mdt_signos_mds_examen_id_fkey" FOREIGN KEY ("mds_examen_id") REFERENCES "mdt_examenes"("mde_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mdt_informes" ADD CONSTRAINT "mdt_informes_mdi_examen_id_fkey" FOREIGN KEY ("mdi_examen_id") REFERENCES "mdt_examenes"("mde_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mdt_certificados" ADD CONSTRAINT "mdt_certificados_mdx_examen_id_fkey" FOREIGN KEY ("mdx_examen_id") REFERENCES "mdt_examenes"("mde_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mdt_registros" ADD CONSTRAINT "mdt_registros_mdr_turno_id_fkey" FOREIGN KEY ("mdr_turno_id") REFERENCES "mdt_turnos"("mdt_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Citas (Pre, Post y Control) con fecha y ficha; los trámites de incapacidad (INCAP) usan las fichas del médico.
ALTER TABLE "mdt_examenes" DROP CONSTRAINT "mdt_examenes_valores";
ALTER TABLE "mdt_examenes" ADD CONSTRAINT "mdt_examenes_valores" CHECK (
  "mde_sexo" IN ('M', 'F') AND NOT ("mde_posible_embarazo" AND "mde_rayos_x") AND (
    ("mde_tipo" IN ('PRE', 'POST', 'CONTROL') AND "mde_fecha_programada" IS NOT NULL AND "mde_hora_cita" IS NOT NULL AND "mde_ficha" IS NOT NULL AND "mde_ficha" BETWEEN 1 AND 56)
    OR ("mde_tipo" = 'INCAP' AND "mde_tipo_solicitud" IS NOT NULL AND "mde_tipo_solicitud" IN ('INVALIDEZ', 'PUESTO') AND "mde_derivado_id" IS NOT NULL AND "mde_ficha" IS NULL)));
CREATE INDEX "mdt_examenes_paciente_idx" ON "mdt_examenes"("sede_establecimiento_id", "mde_apellido_paterno", "mde_nombres");

-- Una ficha de un médico no se repite el mismo día. Un bloqueo ocupa la ficha igual que un paciente.
CREATE UNIQUE INDEX "mdt_turnos_ficha_vigente_key" ON "mdt_turnos"("sede_establecimiento_id", "mdt_fecha", "mdt_medico_id", "mdt_ficha") WHERE NOT "mdt_anulado";
-- Un paciente no recibe dos fichas el mismo día (la incapacidad sí ocupa varias).
CREATE UNIQUE INDEX "mdt_turnos_paciente_dia_key" ON "mdt_turnos"("mdt_fecha", "mdt_examen_id") WHERE NOT "mdt_anulado" AND "mdt_tipo" <> 'INCAP';
ALTER TABLE "mdt_turnos" ADD CONSTRAINT "mdt_turnos_valores" CHECK (
  "mdt_ficha" BETWEEN 1 AND 99 AND "mdt_tipo" IN ('PRE', 'POST', 'CONTROL', 'INCAP', 'BLOQUEO') AND ("mdt_tipo" = 'BLOQUEO') = ("mdt_examen_id" IS NULL));
ALTER TABLE "mdt_informes" ADD CONSTRAINT "mdt_informes_clase" CHECK ("mdi_clase" IN ('LAB', 'HEMO', 'RX'));
ALTER TABLE "mdt_certificados" ADD CONSTRAINT "mdt_certificados_conclusion" CHECK ("mdx_conclusion" IS NULL OR "mdx_conclusion" IN ('APTO', 'APTO_R', 'NO_APTO'));
ALTER TABLE "mdt_registros" ADD CONSTRAINT "mdt_registros_tipo" CHECK ("mdr_tipo" IN ('VISTO_BUENO', 'ELABORACION'));

-- Sede propietaria de cada registro.
DO $$
DECLARE tabla TEXT;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['mdt_turnos', 'mdt_signos', 'mdt_informes', 'mdt_certificados', 'mdt_registros']
  LOOP
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE', tabla, 'sede_' || tabla || '_fk');
  END LOOP;
END $$;
