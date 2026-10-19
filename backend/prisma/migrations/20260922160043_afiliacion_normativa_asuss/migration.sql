-- DropForeignKey
ALTER TABLE "asegurados" DROP CONSTRAINT "asegurados_sgr_empresa_id_fkey";

-- DropForeignKey
ALTER TABLE "beneficiarios" DROP CONSTRAINT "beneficiarios_bnf_asegurado_id_fkey";

-- DropForeignKey
ALTER TABLE "casos_sociales" DROP CONSTRAINT "casos_sociales_cst_asegurado_id_fkey";

-- DropForeignKey
ALTER TABLE "consentimientos_acceso" DROP CONSTRAINT "consentimientos_acceso_cac_asegurado_id_fkey";

-- DropForeignKey
ALTER TABLE "interconsultas" DROP CONSTRAINT "interconsultas_itc_paciente_id_fkey";

-- DropForeignKey
ALTER TABLE "prescripciones" DROP CONSTRAINT "prescripciones_prs_paciente_id_fkey";

-- DropForeignKey
ALTER TABLE "reservas" DROP CONSTRAINT "reservas_rsr_asegurado_id_fkey";

-- DropForeignKey
ALTER TABLE "reservas" DROP CONSTRAINT "reservas_rsr_beneficiario_id_fkey";

-- AlterTable
ALTER TABLE "aplicaciones_vacuna" DROP COLUMN "apv_asegurado_id",
ADD COLUMN     "apv_persona_id" INTEGER;

-- AlterTable
ALTER TABLE "casos_sociales" DROP COLUMN "cst_asegurado_id",
ADD COLUMN     "cst_persona_id" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "consentimientos_acceso" DROP COLUMN "cac_asegurado_id",
ADD COLUMN     "cac_persona_id" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "consentimientos_procedimiento" DROP COLUMN "cop_asegurado_id",
ADD COLUMN     "cop_persona_id" INTEGER;

-- AlterTable
ALTER TABLE "consultas_odontologicas" DROP COLUMN "cod_asegurado_id",
ADD COLUMN     "cod_persona_id" INTEGER;

-- AlterTable
ALTER TABLE "empresas" ADD COLUMN     "mpr_tipo_empleador" TEXT NOT NULL DEFAULT 'PRIVADO';

-- AlterTable
ALTER TABLE "notificaciones_epidemiologicas" DROP COLUMN "noe_asegurado_id",
ADD COLUMN     "noe_persona_id" INTEGER;

-- AlterTable
ALTER TABLE "reservas" DROP COLUMN "rsr_asegurado_id",
DROP COLUMN "rsr_beneficiario_id",
DROP COLUMN "rsr_es_beneficiario",
ADD COLUMN     "rsr_persona_id" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "solicitudes_transfusion" DROP COLUMN "sot_asegurado_id",
ADD COLUMN     "sot_persona_id" INTEGER;

-- DropTable
DROP TABLE "asegurados";

-- DropTable
DROP TABLE "beneficiarios";

-- CreateTable
CREATE TABLE "personas" (
    "per_id" SERIAL NOT NULL,
    "per_tipo_documento" TEXT NOT NULL DEFAULT 'CI',
    "per_numero_documento" TEXT,
    "per_complemento" TEXT,
    "per_lugar_expedicion" TEXT,
    "per_nombres" TEXT NOT NULL,
    "per_primer_apellido" TEXT NOT NULL,
    "per_segundo_apellido" TEXT,
    "per_fecha_nacimiento" DATE NOT NULL,
    "per_sexo" TEXT NOT NULL,
    "per_nacionalidad" TEXT,
    "per_estado_civil" TEXT,
    "per_fecha_defuncion" DATE,
    "per_telefono" TEXT,
    "per_direccion" TEXT,
    "per_grupo_sanguineo" TEXT,
    "per_estado_identidad" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "per_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "per_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "personas_pkey" PRIMARY KEY ("per_id")
);

-- CreateTable
CREATE TABLE "afiliaciones" (
    "afl_id" SERIAL NOT NULL,
    "afl_persona_id" INTEGER NOT NULL,
    "afl_ente_gestor" TEXT NOT NULL,
    "afl_empleador_id" INTEGER,
    "afl_condicion" TEXT NOT NULL,
    "afl_numero_patronal" TEXT,
    "afl_cargo" TEXT,
    "afl_regional" TEXT,
    "afl_fecha_inicio" DATE NOT NULL,
    "afl_fecha_fin" DATE,
    "afl_estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "afl_motivo" TEXT,
    "afl_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "afiliaciones_pkey" PRIMARY KEY ("afl_id")
);

-- CreateTable
CREATE TABLE "relaciones_familiares" (
    "rlf_id" SERIAL NOT NULL,
    "rlf_titular_persona_id" INTEGER NOT NULL,
    "rlf_beneficiario_persona_id" INTEGER NOT NULL,
    "rlf_parentesco" TEXT NOT NULL,
    "rlf_fecha_inicio" DATE NOT NULL,
    "rlf_fecha_fin" DATE,
    "rlf_estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "rlf_documento_respaldo_id" INTEGER,
    "rlf_observacion" TEXT,
    "rlf_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "relaciones_familiares_pkey" PRIMARY KEY ("rlf_id")
);

-- CreateTable
CREATE TABLE "documentos_respaldo" (
    "dcr_id" SERIAL NOT NULL,
    "dcr_persona_id" INTEGER,
    "dcr_tipo_documento" TEXT NOT NULL,
    "dcr_numero_documento" TEXT,
    "dcr_fecha_emision" DATE,
    "dcr_entidad_emisora" TEXT,
    "dcr_estado_validacion" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "dcr_observacion" TEXT,
    "dcr_usuario_registro" INTEGER,
    "dcr_fecha_registro" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documentos_respaldo_pkey" PRIMARY KEY ("dcr_id")
);

-- CreateTable
CREATE TABLE "validaciones_identidad" (
    "vld_id" SERIAL NOT NULL,
    "vld_persona_id" INTEGER NOT NULL,
    "vld_fuente" TEXT NOT NULL,
    "vld_resultado" TEXT NOT NULL,
    "vld_estado_resultante" TEXT NOT NULL,
    "vld_campos_observados" JSONB,
    "vld_respuesta_cruda" JSONB,
    "vld_mensaje" TEXT,
    "vld_usuario_id" INTEGER,
    "vld_fecha_consulta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "validaciones_identidad_pkey" PRIMARY KEY ("vld_id")
);

-- CreateTable
CREATE TABLE "auditoria_afiliacion" (
    "ada_id" SERIAL NOT NULL,
    "ada_fecha_hora" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ada_usuario_id" INTEGER,
    "ada_usuario" TEXT NOT NULL,
    "ada_operacion" TEXT NOT NULL,
    "ada_entidad" TEXT NOT NULL,
    "ada_entidad_id" INTEGER NOT NULL,
    "ada_campo" TEXT,
    "ada_valor_anterior" TEXT,
    "ada_valor_nuevo" TEXT,
    "ada_motivo" TEXT,
    "ada_documento_respaldo_id" INTEGER,

    CONSTRAINT "auditoria_afiliacion_pkey" PRIMARY KEY ("ada_id")
);

-- CreateIndex
CREATE INDEX "personas_per_primer_apellido_per_nombres_idx" ON "personas"("per_primer_apellido", "per_nombres");

-- CreateIndex
CREATE UNIQUE INDEX "personas_per_tipo_documento_per_numero_documento_per_comple_key" ON "personas"("per_tipo_documento", "per_numero_documento", "per_complemento");

-- CreateIndex
CREATE INDEX "afiliaciones_afl_persona_id_afl_fecha_fin_idx" ON "afiliaciones"("afl_persona_id", "afl_fecha_fin");

-- CreateIndex
CREATE INDEX "relaciones_familiares_rlf_titular_persona_id_rlf_fecha_fin_idx" ON "relaciones_familiares"("rlf_titular_persona_id", "rlf_fecha_fin");

-- CreateIndex
CREATE INDEX "relaciones_familiares_rlf_beneficiario_persona_id_rlf_fecha_idx" ON "relaciones_familiares"("rlf_beneficiario_persona_id", "rlf_fecha_fin");

-- CreateIndex
CREATE INDEX "validaciones_identidad_vld_persona_id_vld_fecha_consulta_idx" ON "validaciones_identidad"("vld_persona_id", "vld_fecha_consulta");

-- CreateIndex
CREATE INDEX "auditoria_afiliacion_ada_entidad_ada_entidad_id_idx" ON "auditoria_afiliacion"("ada_entidad", "ada_entidad_id");

-- CreateIndex
CREATE UNIQUE INDEX "empresas_mpr_nit_key" ON "empresas"("mpr_nit");

-- AddForeignKey
ALTER TABLE "afiliaciones" ADD CONSTRAINT "afiliaciones_afl_persona_id_fkey" FOREIGN KEY ("afl_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "afiliaciones" ADD CONSTRAINT "afiliaciones_afl_empleador_id_fkey" FOREIGN KEY ("afl_empleador_id") REFERENCES "empresas"("mpr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relaciones_familiares" ADD CONSTRAINT "relaciones_familiares_rlf_titular_persona_id_fkey" FOREIGN KEY ("rlf_titular_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relaciones_familiares" ADD CONSTRAINT "relaciones_familiares_rlf_beneficiario_persona_id_fkey" FOREIGN KEY ("rlf_beneficiario_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relaciones_familiares" ADD CONSTRAINT "relaciones_familiares_rlf_documento_respaldo_id_fkey" FOREIGN KEY ("rlf_documento_respaldo_id") REFERENCES "documentos_respaldo"("dcr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos_respaldo" ADD CONSTRAINT "documentos_respaldo_dcr_persona_id_fkey" FOREIGN KEY ("dcr_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "validaciones_identidad" ADD CONSTRAINT "validaciones_identidad_vld_persona_id_fkey" FOREIGN KEY ("vld_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_rsr_persona_id_fkey" FOREIGN KEY ("rsr_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interconsultas" ADD CONSTRAINT "interconsultas_itc_paciente_id_fkey" FOREIGN KEY ("itc_paciente_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "prescripciones" ADD CONSTRAINT "prescripciones_prs_paciente_id_fkey" FOREIGN KEY ("prs_paciente_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "evoluciones_medicas" ADD CONSTRAINT "evoluciones_medicas_vlc_paciente_id_fkey" FOREIGN KEY ("vlc_paciente_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_alta" ADD CONSTRAINT "solicitudes_alta_alt_paciente_id_fkey" FOREIGN KEY ("alt_paciente_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "casos_sociales" ADD CONSTRAINT "casos_sociales_cst_persona_id_fkey" FOREIGN KEY ("cst_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consentimientos_acceso" ADD CONSTRAINT "consentimientos_acceso_cac_persona_id_fkey" FOREIGN KEY ("cac_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_consulta" ADD CONSTRAINT "notas_consulta_ntc_paciente_id_fkey" FOREIGN KEY ("ntc_paciente_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "aplicaciones_vacuna" ADD CONSTRAINT "aplicaciones_vacuna_apv_persona_id_fkey" FOREIGN KEY ("apv_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultas_odontologicas" ADD CONSTRAINT "consultas_odontologicas_cod_persona_id_fkey" FOREIGN KEY ("cod_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_transfusion" ADD CONSTRAINT "solicitudes_transfusion_sot_persona_id_fkey" FOREIGN KEY ("sot_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones_epidemiologicas" ADD CONSTRAINT "notificaciones_epidemiologicas_noe_persona_id_fkey" FOREIGN KEY ("noe_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consentimientos_procedimiento" ADD CONSTRAINT "consentimientos_procedimiento_cop_persona_id_fkey" FOREIGN KEY ("cop_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;

