-- CreateTable
CREATE TABLE "padron_legado" (
    "pld_id" SERIAL NOT NULL,
    "pld_legado_id" INTEGER NOT NULL,
    "pld_persona_id" INTEGER,
    "pld_estado_importacion" TEXT NOT NULL,
    "pld_motivo_rechazo" TEXT,
    "pld_detalle_rechazo" TEXT,
    "pld_coincide_con_persona_id" INTEGER,
    "pld_matricula_legada" TEXT,
    "pld_tipo_afiliado" TEXT,
    "pld_estado_legado" TEXT,
    "pld_datos" JSONB NOT NULL,
    "pld_importado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "padron_legado_pkey" PRIMARY KEY ("pld_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "padron_legado_pld_legado_id_key" ON "padron_legado"("pld_legado_id");

-- CreateIndex
CREATE UNIQUE INDEX "padron_legado_pld_persona_id_key" ON "padron_legado"("pld_persona_id");

-- CreateIndex
CREATE INDEX "padron_legado_pld_matricula_legada_idx" ON "padron_legado"("pld_matricula_legada");

-- CreateIndex
CREATE INDEX "padron_legado_pld_estado_importacion_pld_motivo_rechazo_idx" ON "padron_legado"("pld_estado_importacion", "pld_motivo_rechazo");

-- AddForeignKey
ALTER TABLE "padron_legado" ADD CONSTRAINT "padron_legado_pld_persona_id_fkey" FOREIGN KEY ("pld_persona_id") REFERENCES "personas"("per_id") ON DELETE SET NULL ON UPDATE CASCADE;
