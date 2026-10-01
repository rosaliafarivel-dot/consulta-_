-- CreateTable
CREATE TABLE "reservas" (
    "rsr_id" SERIAL NOT NULL,
    "rsr_asegurado_id" INTEGER NOT NULL,
    "rsr_es_beneficiario" BOOLEAN NOT NULL DEFAULT false,
    "rsr_beneficiario_id" INTEGER,
    "rsr_medico_id" INTEGER NOT NULL,
    "rsr_consultorio_id" INTEGER NOT NULL,
    "rsr_especialidad_id" INTEGER NOT NULL,
    "rsr_establecimiento_id" INTEGER NOT NULL,
    "rsr_fecha" DATE NOT NULL,
    "rsr_hora" TEXT NOT NULL,
    "rsr_turno" TEXT NOT NULL,
    "rsr_estado" TEXT NOT NULL DEFAULT 'pendiente',
    "rsr_canal" TEXT NOT NULL,
    "rsr_observaciones" TEXT NOT NULL DEFAULT '',
    "rsr_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rsr_motivo_inasistencia" TEXT,
    "rsr_motivo_no_asignada" TEXT,

    CONSTRAINT "reservas_pkey" PRIMARY KEY ("rsr_id")
);

-- CreateTable
CREATE TABLE "ausencias" (
    "aus_id" SERIAL NOT NULL,
    "aus_medico_id" INTEGER NOT NULL,
    "aus_fecha_desde" DATE NOT NULL,
    "aus_fecha_hasta" DATE NOT NULL,
    "aus_tipo" TEXT NOT NULL,
    "aus_motivo" TEXT NOT NULL,

    CONSTRAINT "ausencias_pkey" PRIMARY KEY ("aus_id")
);

-- CreateTable
CREATE TABLE "interconsultas" (
    "itc_id" SERIAL NOT NULL,
    "itc_paciente_id" INTEGER,
    "itc_paciente_nombre" TEXT NOT NULL,
    "itc_medico_solicitante" TEXT NOT NULL,
    "itc_especialidad_id" INTEGER NOT NULL,
    "itc_motivo" TEXT NOT NULL,
    "itc_urgente" BOOLEAN NOT NULL DEFAULT false,
    "itc_estado" TEXT NOT NULL DEFAULT 'pendiente',
    "itc_fecha_solicitud" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "itc_fecha_respuesta" DATE,
    "itc_respuesta" TEXT,

    CONSTRAINT "interconsultas_pkey" PRIMARY KEY ("itc_id")
);

-- CreateTable
CREATE TABLE "prescripciones" (
    "prs_id" SERIAL NOT NULL,
    "prs_codigo" TEXT NOT NULL,
    "prs_paciente_id" INTEGER,
    "prs_paciente_nombre" TEXT NOT NULL,
    "prs_medico_nombre" TEXT NOT NULL,
    "prs_diagnostico_id" INTEGER,
    "prs_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prs_estado" TEXT NOT NULL DEFAULT 'emitida',

    CONSTRAINT "prescripciones_pkey" PRIMARY KEY ("prs_id")
);

-- CreateTable
CREATE TABLE "prescripcion_items" (
    "id" SERIAL NOT NULL,
    "prs_id" INTEGER NOT NULL,
    "itp_medicamento_id" INTEGER,
    "itp_medicamento_nombre" TEXT NOT NULL,
    "itp_dosis" TEXT NOT NULL,
    "itp_frecuencia" TEXT NOT NULL,
    "itp_duracion" TEXT NOT NULL,
    "itp_via" TEXT NOT NULL,

    CONSTRAINT "prescripcion_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventarios" (
    "nvn_id" SERIAL NOT NULL,
    "nvn_medicamento_id" INTEGER NOT NULL,
    "nvn_farmacia_id" INTEGER NOT NULL,
    "nvn_existencia" INTEGER NOT NULL,
    "nvn_stock_minimo" INTEGER NOT NULL,
    "nvn_stock_maximo" INTEGER NOT NULL,
    "nvn_lote" TEXT NOT NULL,
    "nvn_fecha_vencimiento" DATE NOT NULL,
    "nvn_proveedor" TEXT NOT NULL,
    "nvn_actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventarios_pkey" PRIMARY KEY ("nvn_id")
);

-- CreateTable
CREATE TABLE "reacciones_adversas" (
    "rva_id" SERIAL NOT NULL,
    "rva_paciente" TEXT NOT NULL,
    "rva_medicamento_id" INTEGER NOT NULL,
    "rva_reaccion" TEXT NOT NULL,
    "rva_gravedad" TEXT NOT NULL,
    "rva_descripcion" TEXT NOT NULL,
    "rva_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rva_estado" TEXT NOT NULL DEFAULT 'reportado',
    "rva_notas_seguimiento" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "reacciones_adversas_pkey" PRIMARY KEY ("rva_id")
);

-- CreateTable
CREATE TABLE "ingresos_cabecera" (
    "igc_id" SERIAL NOT NULL,
    "igc_codigo" TEXT NOT NULL,
    "igc_almacen_id" INTEGER NOT NULL,
    "igc_tipo" TEXT NOT NULL,
    "igc_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "igc_proveedor" TEXT NOT NULL,
    "igc_observaciones" TEXT NOT NULL DEFAULT '',
    "igc_estado" TEXT NOT NULL DEFAULT 'pendiente',

    CONSTRAINT "ingresos_cabecera_pkey" PRIMARY KEY ("igc_id")
);

-- CreateTable
CREATE TABLE "ingresos_detalle" (
    "igd_id" SERIAL NOT NULL,
    "igd_cabecera_id" INTEGER NOT NULL,
    "igd_medicamento_id" INTEGER NOT NULL,
    "igd_cantidad" INTEGER NOT NULL,
    "igd_lote" TEXT NOT NULL,
    "igd_fecha_vencimiento" DATE NOT NULL,

    CONSTRAINT "ingresos_detalle_pkey" PRIMARY KEY ("igd_id")
);

-- CreateTable
CREATE TABLE "remisiones_cabecera" (
    "rmc_id" SERIAL NOT NULL,
    "rmc_codigo" TEXT NOT NULL,
    "rmc_almacen_id" INTEGER NOT NULL,
    "rmc_tipo" TEXT NOT NULL,
    "rmc_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rmc_destino" TEXT NOT NULL,
    "rmc_observaciones" TEXT NOT NULL DEFAULT '',
    "rmc_estado" TEXT NOT NULL DEFAULT 'pendiente',

    CONSTRAINT "remisiones_cabecera_pkey" PRIMARY KEY ("rmc_id")
);

-- CreateTable
CREATE TABLE "remisiones_detalle" (
    "rmd_id" SERIAL NOT NULL,
    "rmd_cabecera_id" INTEGER NOT NULL,
    "rmd_medicamento_id" INTEGER NOT NULL,
    "rmd_cantidad" INTEGER NOT NULL,
    "rmd_lote" TEXT NOT NULL,

    CONSTRAINT "remisiones_detalle_pkey" PRIMARY KEY ("rmd_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "prescripciones_prs_codigo_key" ON "prescripciones"("prs_codigo");

-- CreateIndex
CREATE UNIQUE INDEX "ingresos_cabecera_igc_codigo_key" ON "ingresos_cabecera"("igc_codigo");

-- CreateIndex
CREATE UNIQUE INDEX "remisiones_cabecera_rmc_codigo_key" ON "remisiones_cabecera"("rmc_codigo");

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_rsr_asegurado_id_fkey" FOREIGN KEY ("rsr_asegurado_id") REFERENCES "asegurados"("sgr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_rsr_beneficiario_id_fkey" FOREIGN KEY ("rsr_beneficiario_id") REFERENCES "beneficiarios"("bnf_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_rsr_medico_id_fkey" FOREIGN KEY ("rsr_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_rsr_consultorio_id_fkey" FOREIGN KEY ("rsr_consultorio_id") REFERENCES "consultorios"("cns_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_rsr_especialidad_id_fkey" FOREIGN KEY ("rsr_especialidad_id") REFERENCES "especialidades"("spc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_rsr_establecimiento_id_fkey" FOREIGN KEY ("rsr_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ausencias" ADD CONSTRAINT "ausencias_aus_medico_id_fkey" FOREIGN KEY ("aus_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interconsultas" ADD CONSTRAINT "interconsultas_itc_paciente_id_fkey" FOREIGN KEY ("itc_paciente_id") REFERENCES "asegurados"("sgr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interconsultas" ADD CONSTRAINT "interconsultas_itc_especialidad_id_fkey" FOREIGN KEY ("itc_especialidad_id") REFERENCES "especialidades"("spc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescripciones" ADD CONSTRAINT "prescripciones_prs_paciente_id_fkey" FOREIGN KEY ("prs_paciente_id") REFERENCES "asegurados"("sgr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescripciones" ADD CONSTRAINT "prescripciones_prs_diagnostico_id_fkey" FOREIGN KEY ("prs_diagnostico_id") REFERENCES "diagnosticos"("dgn_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescripcion_items" ADD CONSTRAINT "prescripcion_items_prs_id_fkey" FOREIGN KEY ("prs_id") REFERENCES "prescripciones"("prs_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescripcion_items" ADD CONSTRAINT "prescripcion_items_itp_medicamento_id_fkey" FOREIGN KEY ("itp_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventarios" ADD CONSTRAINT "inventarios_nvn_medicamento_id_fkey" FOREIGN KEY ("nvn_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reacciones_adversas" ADD CONSTRAINT "reacciones_adversas_rva_medicamento_id_fkey" FOREIGN KEY ("rva_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ingresos_cabecera" ADD CONSTRAINT "ingresos_cabecera_igc_almacen_id_fkey" FOREIGN KEY ("igc_almacen_id") REFERENCES "almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ingresos_detalle" ADD CONSTRAINT "ingresos_detalle_igd_cabecera_id_fkey" FOREIGN KEY ("igd_cabecera_id") REFERENCES "ingresos_cabecera"("igc_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ingresos_detalle" ADD CONSTRAINT "ingresos_detalle_igd_medicamento_id_fkey" FOREIGN KEY ("igd_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "remisiones_cabecera" ADD CONSTRAINT "remisiones_cabecera_rmc_almacen_id_fkey" FOREIGN KEY ("rmc_almacen_id") REFERENCES "almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "remisiones_detalle" ADD CONSTRAINT "remisiones_detalle_rmd_cabecera_id_fkey" FOREIGN KEY ("rmd_cabecera_id") REFERENCES "remisiones_cabecera"("rmc_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "remisiones_detalle" ADD CONSTRAINT "remisiones_detalle_rmd_medicamento_id_fkey" FOREIGN KEY ("rmd_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE RESTRICT ON UPDATE CASCADE;
