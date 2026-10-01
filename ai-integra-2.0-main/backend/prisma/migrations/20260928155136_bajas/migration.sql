-- AlterTable
ALTER TABLE "afiliaciones" ADD COLUMN     "afl_cesantia_hasta" DATE;

-- AlterTable
ALTER TABLE "documentos_respaldo" ADD COLUMN     "dcr_baja_id" INTEGER;

-- AlterTable
ALTER TABLE "relaciones_familiares" ADD COLUMN     "rlf_prorroga_estudios_hasta" DATE;

-- CreateTable
CREATE TABLE "bajas" (
    "baj_id" SERIAL NOT NULL,
    "baj_persona_id" INTEGER NOT NULL,
    "baj_tipo" TEXT NOT NULL,
    "baj_causal" TEXT NOT NULL,
    "baj_causal_detalle" TEXT,
    "baj_fecha_hecho_generador" DATE NOT NULL,
    "baj_fecha_presentacion" DATE NOT NULL,
    "baj_empresa_id" INTEGER,
    "baj_afiliacion_id" INTEGER,
    "baj_relacion_id" INTEGER,
    "baj_meses_cotizados" INTEGER,
    "baj_cesantia_hasta" DATE,
    "baj_baja_origen_id" INTEGER,
    "baj_estado" TEXT NOT NULL DEFAULT 'REGISTRADA',
    "baj_observacion" TEXT,
    "baj_usuario_id" INTEGER,
    "baj_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bajas_pkey" PRIMARY KEY ("baj_id")
);

-- CreateIndex
CREATE INDEX "bajas_baj_persona_id_idx" ON "bajas"("baj_persona_id");

-- CreateIndex
CREATE INDEX "bajas_baj_estado_baj_fecha_presentacion_idx" ON "bajas"("baj_estado", "baj_fecha_presentacion");

-- CreateIndex
CREATE INDEX "documentos_respaldo_dcr_baja_id_idx" ON "documentos_respaldo"("dcr_baja_id");

-- AddForeignKey
ALTER TABLE "documentos_respaldo" ADD CONSTRAINT "documentos_respaldo_dcr_baja_id_fkey" FOREIGN KEY ("dcr_baja_id") REFERENCES "bajas"("baj_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bajas" ADD CONSTRAINT "bajas_baj_persona_id_fkey" FOREIGN KEY ("baj_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bajas" ADD CONSTRAINT "bajas_baj_empresa_id_fkey" FOREIGN KEY ("baj_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bajas" ADD CONSTRAINT "bajas_baj_baja_origen_id_fkey" FOREIGN KEY ("baj_baja_origen_id") REFERENCES "bajas"("baj_id") ON DELETE SET NULL ON UPDATE CASCADE;
