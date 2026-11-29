-- AlterTable
ALTER TABLE "consentimientos_acceso" ADD COLUMN     "cac_solicitante_id" INTEGER,
ADD COLUMN     "cac_otorgado_en" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "alergias_paciente" (
    "alg_id" SERIAL NOT NULL,
    "alg_persona_id" INTEGER NOT NULL,
    "alg_tipo" TEXT NOT NULL,
    "alg_sustancia" TEXT NOT NULL,
    "alg_reaccion" TEXT,
    "alg_gravedad" TEXT NOT NULL DEFAULT 'leve',
    "alg_estado" TEXT NOT NULL DEFAULT 'activa',
    "alg_observaciones" TEXT,
    "alg_registrado_por" INTEGER,
    "alg_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alg_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alergias_paciente_pkey" PRIMARY KEY ("alg_id")
);

-- CreateTable
CREATE TABLE "antecedentes_paciente" (
    "ant_id" SERIAL NOT NULL,
    "ant_persona_id" INTEGER NOT NULL,
    "ant_categoria" TEXT NOT NULL,
    "ant_descripcion" TEXT NOT NULL,
    "ant_parentesco" TEXT,
    "ant_anio_inicio" INTEGER,
    "ant_estado" TEXT NOT NULL DEFAULT 'activo',
    "ant_observaciones" TEXT,
    "ant_registrado_por" INTEGER,
    "ant_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ant_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "antecedentes_paciente_pkey" PRIMARY KEY ("ant_id")
);

-- CreateIndex
CREATE INDEX "alergias_paciente_alg_persona_id_alg_estado_idx" ON "alergias_paciente"("alg_persona_id", "alg_estado");

-- CreateIndex
CREATE INDEX "antecedentes_paciente_ant_persona_id_ant_categoria_idx" ON "antecedentes_paciente"("ant_persona_id", "ant_categoria");

-- CreateIndex
CREATE INDEX "consentimientos_acceso_cac_persona_id_cac_solicitante_id_ca_idx" ON "consentimientos_acceso"("cac_persona_id", "cac_solicitante_id", "cac_estado");

-- AddForeignKey
ALTER TABLE "alergias_paciente" ADD CONSTRAINT "alergias_paciente_alg_persona_id_fkey" FOREIGN KEY ("alg_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "antecedentes_paciente" ADD CONSTRAINT "antecedentes_paciente_ant_persona_id_fkey" FOREIGN KEY ("ant_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;
