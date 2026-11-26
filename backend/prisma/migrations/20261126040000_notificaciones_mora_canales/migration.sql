-- AlterTable
ALTER TABLE "empresas" ADD COLUMN "mpr_correo_notificaciones" TEXT,
ADD COLUMN "mpr_celular_notificaciones" TEXT;

-- CreateTable
CREATE TABLE "notificaciones_mora" (
    "ntm_id" SERIAL NOT NULL,
    "ntm_empresa_id" INTEGER NOT NULL,
    "ntm_etapa_accion" TEXT NOT NULL,
    "ntm_canal" TEXT NOT NULL,
    "ntm_destinatario" TEXT NOT NULL,
    "ntm_periodos_referencia" TEXT NOT NULL,
    "ntm_clave_idempotencia" TEXT NOT NULL,
    "ntm_asunto" TEXT NOT NULL,
    "ntm_mensaje" TEXT NOT NULL,
    "ntm_estado" TEXT NOT NULL,
    "ntm_proveedor" TEXT NOT NULL,
    "ntm_respuesta_externa" JSONB,
    "ntm_error_detalle" TEXT,
    "ntm_es_automatico" BOOLEAN NOT NULL DEFAULT true,
    "ntm_usuario_id" INTEGER,
    "ntm_enviado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificaciones_mora_pkey" PRIMARY KEY ("ntm_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "notificaciones_mora_ntm_clave_idempotencia_key" ON "notificaciones_mora"("ntm_clave_idempotencia");

-- CreateIndex
CREATE INDEX "notificaciones_mora_ntm_empresa_id_ntm_enviado_en_idx" ON "notificaciones_mora"("ntm_empresa_id", "ntm_enviado_en");

-- AddForeignKey
ALTER TABLE "notificaciones_mora" ADD CONSTRAINT "notificaciones_mora_ntm_empresa_id_fkey" FOREIGN KEY ("ntm_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;
