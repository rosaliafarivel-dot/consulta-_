-- AlterTable
ALTER TABLE "notas_consulta" ADD COLUMN     "ntc_perimetro_cefalico" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "fichas_ginecologicas" (
    "fgi_id" SERIAL NOT NULL,
    "fgi_persona_id" INTEGER,
    "fgi_reserva_id" INTEGER,
    "fgi_nota_consulta_id" INTEGER,
    "fgi_ci" TEXT NOT NULL,
    "fgi_paciente" TEXT NOT NULL,
    "fgi_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fgi_menarquia_edad" INTEGER,
    "fgi_fum" DATE,
    "fgi_ciclo_duracion_dias" INTEGER,
    "fgi_ciclo_frecuencia_dias" INTEGER,
    "fgi_ciclo_regular" BOOLEAN,
    "fgi_caracteristicas_sangrado" TEXT,
    "fgi_dismenorrea" TEXT,
    "fgi_menopausia" BOOLEAN,
    "fgi_edad_menopausia" INTEGER,
    "fgi_metodo_anticonceptivo" TEXT,
    "fgi_antecedentes_ginecologicos" TEXT,
    "fgi_antecedentes_its" TEXT,
    "fgi_inspeccion_genital" TEXT,
    "fgi_especuloscopia" TEXT,
    "fgi_cuello_uterino" TEXT,
    "fgi_flujo_vaginal" TEXT,
    "fgi_tacto_vaginal" TEXT,
    "fgi_utero_anexos" TEXT,
    "fgi_hallazgos" TEXT,
    "fgi_pap_fecha" DATE,
    "fgi_pap_resultado" TEXT,
    "fgi_hpv_fecha" DATE,
    "fgi_hpv_resultado" TEXT,
    "fgi_mamografia_fecha" DATE,
    "fgi_mamografia_resultado" TEXT,
    "fgi_procedimientos" TEXT,

    CONSTRAINT "fichas_ginecologicas_pkey" PRIMARY KEY ("fgi_id")
);

-- CreateTable
CREATE TABLE "fichas_obstetricas" (
    "fob_id" SERIAL NOT NULL,
    "fob_persona_id" INTEGER,
    "fob_reserva_id" INTEGER,
    "fob_nota_consulta_id" INTEGER,
    "fob_ci" TEXT NOT NULL,
    "fob_paciente" TEXT NOT NULL,
    "fob_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fob_gestaciones" INTEGER,
    "fob_partos" INTEGER,
    "fob_cesareas" INTEGER,
    "fob_abortos" INTEGER,
    "fob_hijos_vivos" INTEGER,
    "fob_complicaciones_previas" TEXT,
    "fob_fum" DATE,
    "fob_eg_semanas" INTEGER,
    "fob_eg_dias" INTEGER,
    "fob_fpp" DATE,
    "fob_tipo_embarazo" TEXT,
    "fob_embarazo_riesgo" BOOLEAN,
    "fob_motivo_riesgo" TEXT,
    "fob_numero_controles" INTEGER,
    "fob_peso" DOUBLE PRECISION,
    "fob_presion_arterial" TEXT,
    "fob_altura_uterina" DOUBLE PRECISION,
    "fob_fcf" INTEGER,
    "fob_movimientos_fetales" BOOLEAN,
    "fob_presentacion_fetal" TEXT,
    "fob_edema" TEXT,
    "fob_sangrado" BOOLEAN,
    "fob_contracciones" BOOLEAN,
    "fob_signos_alarma" TEXT,
    "fob_grupo_rh" TEXT,
    "fob_laboratorios" TEXT,
    "fob_ecografia" TEXT,
    "fob_tamizajes" TEXT,

    CONSTRAINT "fichas_obstetricas_pkey" PRIMARY KEY ("fob_id")
);

-- CreateTable
CREATE TABLE "fichas_pediatricas" (
    "fpe_id" SERIAL NOT NULL,
    "fpe_persona_id" INTEGER,
    "fpe_reserva_id" INTEGER,
    "fpe_nota_consulta_id" INTEGER,
    "fpe_ci" TEXT NOT NULL,
    "fpe_paciente" TEXT NOT NULL,
    "fpe_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fpe_desarrollo_motor" TEXT,
    "fpe_desarrollo_lenguaje" TEXT,
    "fpe_desarrollo_social" TEXT,
    "fpe_desarrollo_cognitivo" TEXT,
    "fpe_hitos_alcanzados" TEXT,
    "fpe_lactancia" TEXT,
    "fpe_alimentacion_complementaria" TEXT,
    "fpe_alimentacion_actual" TEXT,
    "fpe_evaluacion_nutricional" TEXT,
    "fpe_prematuridad" BOOLEAN,
    "fpe_semanas_gestacion_nacer" INTEGER,
    "fpe_peso_nacer" DOUBLE PRECISION,
    "fpe_complicaciones_neonatales" TEXT,
    "fpe_hospitalizaciones" TEXT,
    "fpe_responsable_nombre" TEXT,
    "fpe_responsable_parentesco" TEXT,

    CONSTRAINT "fichas_pediatricas_pkey" PRIMARY KEY ("fpe_id")
);

-- CreateTable
CREATE TABLE "fichas_oftalmologicas" (
    "fof_id" SERIAL NOT NULL,
    "fof_persona_id" INTEGER,
    "fof_reserva_id" INTEGER,
    "fof_nota_consulta_id" INTEGER,
    "fof_ci" TEXT NOT NULL,
    "fof_paciente" TEXT NOT NULL,
    "fof_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fof_av_sc_od" TEXT,
    "fof_av_sc_oi" TEXT,
    "fof_av_cc_od" TEXT,
    "fof_av_cc_oi" TEXT,
    "fof_esfera_od" DOUBLE PRECISION,
    "fof_cilindro_od" DOUBLE PRECISION,
    "fof_eje_od" INTEGER,
    "fof_adicion_od" DOUBLE PRECISION,
    "fof_esfera_oi" DOUBLE PRECISION,
    "fof_cilindro_oi" DOUBLE PRECISION,
    "fof_eje_oi" INTEGER,
    "fof_adicion_oi" DOUBLE PRECISION,
    "fof_distancia_pupilar" DOUBLE PRECISION,
    "fof_examen_od" JSONB NOT NULL DEFAULT '{}',
    "fof_examen_oi" JSONB NOT NULL DEFAULT '{}',
    "fof_pio_od" DOUBLE PRECISION,
    "fof_pio_oi" DOUBLE PRECISION,
    "fof_pio_metodo" TEXT,
    "fof_movimientos_oculares" TEXT,
    "fof_alineacion" TEXT,
    "fof_diplopia" BOOLEAN,
    "fof_campos_visuales" TEXT,
    "fof_diagnostico_lateralidad" TEXT,
    "fof_diagnostico_detalle" TEXT,

    CONSTRAINT "fichas_oftalmologicas_pkey" PRIMARY KEY ("fof_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "fichas_ginecologicas_fgi_nota_consulta_id_key" ON "fichas_ginecologicas"("fgi_nota_consulta_id");

-- CreateIndex
CREATE INDEX "fichas_ginecologicas_fgi_persona_id_fgi_fecha_idx" ON "fichas_ginecologicas"("fgi_persona_id", "fgi_fecha");

-- CreateIndex
CREATE UNIQUE INDEX "fichas_obstetricas_fob_nota_consulta_id_key" ON "fichas_obstetricas"("fob_nota_consulta_id");

-- CreateIndex
CREATE INDEX "fichas_obstetricas_fob_persona_id_fob_fecha_idx" ON "fichas_obstetricas"("fob_persona_id", "fob_fecha");

-- CreateIndex
CREATE UNIQUE INDEX "fichas_pediatricas_fpe_nota_consulta_id_key" ON "fichas_pediatricas"("fpe_nota_consulta_id");

-- CreateIndex
CREATE INDEX "fichas_pediatricas_fpe_persona_id_fpe_fecha_idx" ON "fichas_pediatricas"("fpe_persona_id", "fpe_fecha");

-- CreateIndex
CREATE UNIQUE INDEX "fichas_oftalmologicas_fof_nota_consulta_id_key" ON "fichas_oftalmologicas"("fof_nota_consulta_id");

-- CreateIndex
CREATE INDEX "fichas_oftalmologicas_fof_persona_id_fof_fecha_idx" ON "fichas_oftalmologicas"("fof_persona_id", "fof_fecha");

-- AddForeignKey
ALTER TABLE "fichas_ginecologicas" ADD CONSTRAINT "fichas_ginecologicas_fgi_persona_id_fkey" FOREIGN KEY ("fgi_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_ginecologicas" ADD CONSTRAINT "fichas_ginecologicas_fgi_reserva_id_fkey" FOREIGN KEY ("fgi_reserva_id") REFERENCES "reservas"("rsr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_ginecologicas" ADD CONSTRAINT "fichas_ginecologicas_fgi_nota_consulta_id_fkey" FOREIGN KEY ("fgi_nota_consulta_id") REFERENCES "notas_consulta"("ntc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_obstetricas" ADD CONSTRAINT "fichas_obstetricas_fob_persona_id_fkey" FOREIGN KEY ("fob_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_obstetricas" ADD CONSTRAINT "fichas_obstetricas_fob_reserva_id_fkey" FOREIGN KEY ("fob_reserva_id") REFERENCES "reservas"("rsr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_obstetricas" ADD CONSTRAINT "fichas_obstetricas_fob_nota_consulta_id_fkey" FOREIGN KEY ("fob_nota_consulta_id") REFERENCES "notas_consulta"("ntc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_pediatricas" ADD CONSTRAINT "fichas_pediatricas_fpe_persona_id_fkey" FOREIGN KEY ("fpe_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_pediatricas" ADD CONSTRAINT "fichas_pediatricas_fpe_reserva_id_fkey" FOREIGN KEY ("fpe_reserva_id") REFERENCES "reservas"("rsr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_pediatricas" ADD CONSTRAINT "fichas_pediatricas_fpe_nota_consulta_id_fkey" FOREIGN KEY ("fpe_nota_consulta_id") REFERENCES "notas_consulta"("ntc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_oftalmologicas" ADD CONSTRAINT "fichas_oftalmologicas_fof_persona_id_fkey" FOREIGN KEY ("fof_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_oftalmologicas" ADD CONSTRAINT "fichas_oftalmologicas_fof_reserva_id_fkey" FOREIGN KEY ("fof_reserva_id") REFERENCES "reservas"("rsr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fichas_oftalmologicas" ADD CONSTRAINT "fichas_oftalmologicas_fof_nota_consulta_id_fkey" FOREIGN KEY ("fof_nota_consulta_id") REFERENCES "notas_consulta"("ntc_id") ON DELETE SET NULL ON UPDATE CASCADE;

