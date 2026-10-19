-- CreateTable
CREATE TABLE "vacunas" (
    "vac_id" SERIAL NOT NULL,
    "vac_nombre" TEXT NOT NULL,
    "vac_fabricante" TEXT NOT NULL,
    "vac_enfermedad_prevenida" TEXT NOT NULL,
    "vac_dosis_requeridas" INTEGER NOT NULL,
    "vac_estado" TEXT NOT NULL DEFAULT 'activo',

    CONSTRAINT "vacunas_pkey" PRIMARY KEY ("vac_id")
);

-- CreateTable
CREATE TABLE "aplicaciones_vacuna" (
    "apv_id" SERIAL NOT NULL,
    "apv_asegurado_id" INTEGER,
    "apv_ci" TEXT NOT NULL,
    "apv_paciente" TEXT NOT NULL,
    "apv_vacuna_id" INTEGER NOT NULL,
    "apv_dosis_numero" INTEGER NOT NULL,
    "apv_fecha_aplicacion" DATE NOT NULL,
    "apv_lote" TEXT NOT NULL,
    "apv_sitio_aplicacion" TEXT,
    "apv_establecimiento_id" INTEGER,
    "apv_aplicado_por" TEXT NOT NULL,
    "apv_reaccion_adversa" TEXT,
    "apv_estado" TEXT NOT NULL DEFAULT 'aplicada',

    CONSTRAINT "aplicaciones_vacuna_pkey" PRIMARY KEY ("apv_id")
);

-- CreateTable
CREATE TABLE "consultas_odontologicas" (
    "cod_id" SERIAL NOT NULL,
    "cod_asegurado_id" INTEGER,
    "cod_ci" TEXT NOT NULL,
    "cod_paciente" TEXT NOT NULL,
    "cod_odontologo_id" INTEGER,
    "cod_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cod_motivo" TEXT NOT NULL,
    "cod_diagnostico" TEXT NOT NULL,
    "cod_procedimientos_realizados" TEXT,
    "cod_odontograma" JSONB NOT NULL DEFAULT '[]',
    "cod_estado" TEXT NOT NULL DEFAULT 'atendida',

    CONSTRAINT "consultas_odontologicas_pkey" PRIMARY KEY ("cod_id")
);

-- CreateTable
CREATE TABLE "donantes_sangre" (
    "dsg_id" SERIAL NOT NULL,
    "dsg_ci" TEXT NOT NULL,
    "dsg_nombre" TEXT NOT NULL,
    "dsg_tipo_sangre" TEXT NOT NULL,
    "dsg_telefono" TEXT,
    "dsg_fecha_ultima_donacion" DATE,
    "dsg_apto" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "donantes_sangre_pkey" PRIMARY KEY ("dsg_id")
);

-- CreateTable
CREATE TABLE "unidades_sangre" (
    "uds_id" SERIAL NOT NULL,
    "uds_codigo" TEXT NOT NULL,
    "uds_tipo_sangre" TEXT NOT NULL,
    "uds_componente" TEXT NOT NULL,
    "uds_donante_id" INTEGER,
    "uds_fecha_extraccion" DATE NOT NULL,
    "uds_fecha_vencimiento" DATE NOT NULL,
    "uds_estado" TEXT NOT NULL DEFAULT 'disponible',

    CONSTRAINT "unidades_sangre_pkey" PRIMARY KEY ("uds_id")
);

-- CreateTable
CREATE TABLE "solicitudes_transfusion" (
    "sot_id" SERIAL NOT NULL,
    "sot_asegurado_id" INTEGER,
    "sot_ci" TEXT NOT NULL,
    "sot_paciente" TEXT NOT NULL,
    "sot_medico_id" INTEGER,
    "sot_tipo_sangre_requerido" TEXT NOT NULL,
    "sot_componente_requerido" TEXT NOT NULL,
    "sot_cantidad_unidades" INTEGER NOT NULL,
    "sot_urgente" BOOLEAN NOT NULL DEFAULT false,
    "sot_estado" TEXT NOT NULL DEFAULT 'pendiente',
    "sot_unidad_asignada_id" INTEGER,
    "sot_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "solicitudes_transfusion_pkey" PRIMARY KEY ("sot_id")
);

-- CreateTable
CREATE TABLE "enfermedades_notificables" (
    "enn_id" SERIAL NOT NULL,
    "enn_codigo_cie10" TEXT NOT NULL,
    "enn_nombre" TEXT NOT NULL,
    "enn_tipo_notificacion" TEXT NOT NULL,
    "enn_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "enfermedades_notificables_pkey" PRIMARY KEY ("enn_id")
);

-- CreateTable
CREATE TABLE "notificaciones_epidemiologicas" (
    "noe_id" SERIAL NOT NULL,
    "noe_asegurado_id" INTEGER,
    "noe_ci" TEXT NOT NULL,
    "noe_paciente" TEXT NOT NULL,
    "noe_enfermedad_id" INTEGER NOT NULL,
    "noe_fecha_diagnostico" DATE NOT NULL,
    "noe_establecimiento_id" INTEGER,
    "noe_medico_id" INTEGER,
    "noe_origen_tipo" TEXT,
    "noe_origen_id" INTEGER,
    "noe_estado" TEXT NOT NULL DEFAULT 'notificada',
    "noe_observaciones" TEXT,
    "noe_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificaciones_epidemiologicas_pkey" PRIMARY KEY ("noe_id")
);

-- CreateTable
CREATE TABLE "consentimientos_procedimiento" (
    "cop_id" SERIAL NOT NULL,
    "cop_asegurado_id" INTEGER,
    "cop_ci" TEXT NOT NULL,
    "cop_paciente" TEXT NOT NULL,
    "cop_origen_tipo" TEXT NOT NULL,
    "cop_origen_id" INTEGER NOT NULL,
    "cop_procedimiento_descripcion" TEXT NOT NULL,
    "cop_riesgos_explicados" TEXT,
    "cop_medico_id" INTEGER,
    "cop_ci_confirmacion" TEXT,
    "cop_estado" TEXT NOT NULL DEFAULT 'pendiente',
    "cop_fecha_otorgado" TIMESTAMP(3),
    "cop_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consentimientos_procedimiento_pkey" PRIMARY KEY ("cop_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "donantes_sangre_dsg_ci_key" ON "donantes_sangre"("dsg_ci");

-- CreateIndex
CREATE UNIQUE INDEX "unidades_sangre_uds_codigo_key" ON "unidades_sangre"("uds_codigo");

-- AddForeignKey
ALTER TABLE "aplicaciones_vacuna" ADD CONSTRAINT "aplicaciones_vacuna_apv_vacuna_id_fkey" FOREIGN KEY ("apv_vacuna_id") REFERENCES "vacunas"("vac_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultas_odontologicas" ADD CONSTRAINT "consultas_odontologicas_cod_odontologo_id_fkey" FOREIGN KEY ("cod_odontologo_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unidades_sangre" ADD CONSTRAINT "unidades_sangre_uds_donante_id_fkey" FOREIGN KEY ("uds_donante_id") REFERENCES "donantes_sangre"("dsg_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_transfusion" ADD CONSTRAINT "solicitudes_transfusion_sot_medico_id_fkey" FOREIGN KEY ("sot_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_transfusion" ADD CONSTRAINT "solicitudes_transfusion_sot_unidad_asignada_id_fkey" FOREIGN KEY ("sot_unidad_asignada_id") REFERENCES "unidades_sangre"("uds_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones_epidemiologicas" ADD CONSTRAINT "notificaciones_epidemiologicas_noe_enfermedad_id_fkey" FOREIGN KEY ("noe_enfermedad_id") REFERENCES "enfermedades_notificables"("enn_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones_epidemiologicas" ADD CONSTRAINT "notificaciones_epidemiologicas_noe_medico_id_fkey" FOREIGN KEY ("noe_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consentimientos_procedimiento" ADD CONSTRAINT "consentimientos_procedimiento_cop_medico_id_fkey" FOREIGN KEY ("cop_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;
