-- Fase 7b: flujo de transferencias (pendiente → en tránsito → recibida), bajas de stock y stock mínimo.

-- AlterTable: transferencias con flujo
ALTER TABLE "transferencias_cabecera"
    ALTER COLUMN "trc_estado" SET DEFAULT 'pendiente',
    ADD COLUMN "trc_despachada_en" TIMESTAMP(3),
    ADD COLUMN "trc_despachada_por" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "trc_recibida_en" TIMESTAMP(3),
    ADD COLUMN "trc_recibida_por" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "trc_anulada_en" TIMESTAMP(3),
    ADD COLUMN "trc_anulada_por" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "trc_motivo_anulacion" TEXT NOT NULL DEFAULT '';

ALTER TABLE "transferencias_detalle"
    ALTER COLUMN "trt_lote_origen_id" DROP NOT NULL,
    ALTER COLUMN "trt_lote_destino_id" DROP NOT NULL,
    ADD COLUMN "trt_cantidad_recibida" INTEGER NOT NULL DEFAULT 0,
    ADD CONSTRAINT "transferencias_detalle_recibida_no_negativa" CHECK ("trt_cantidad_recibida" >= 0);

-- Las transferencias ya existentes se hicieron «directas»: todo lo despachado se recibió.
UPDATE "transferencias_detalle" SET "trt_cantidad_recibida" = "trt_cantidad";
UPDATE "transferencias_cabecera"
   SET "trc_despachada_en" = "trc_fecha", "trc_despachada_por" = "trc_usuario",
       "trc_recibida_en" = "trc_fecha", "trc_recibida_por" = "trc_usuario"
 WHERE "trc_estado" = 'completada';

-- CreateIndex
CREATE INDEX "transferencias_cabecera_trc_estado_trc_almacen_destino_id_idx" ON "transferencias_cabecera"("trc_estado", "trc_almacen_destino_id");

-- CreateTable
CREATE TABLE "bajas_cabecera" (
    "baj_id" SERIAL NOT NULL,
    "baj_codigo" TEXT NOT NULL,
    "baj_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "baj_almacen_id" INTEGER NOT NULL,
    "baj_motivo" TEXT NOT NULL,
    "baj_observaciones" TEXT NOT NULL DEFAULT '',
    "baj_usuario" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "bajas_cabecera_pkey" PRIMARY KEY ("baj_id")
);

-- CreateTable
CREATE TABLE "bajas_detalle" (
    "bjd_id" SERIAL NOT NULL,
    "bjd_cabecera_id" INTEGER NOT NULL,
    "bjd_medicamento_id" INTEGER NOT NULL,
    "bjd_lote_id" INTEGER NOT NULL,
    "bjd_cantidad" INTEGER NOT NULL,
    "bjd_costo_unitario" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "bajas_detalle_pkey" PRIMARY KEY ("bjd_id"),
    CONSTRAINT "bajas_detalle_cantidad_positiva" CHECK ("bjd_cantidad" > 0)
);

-- CreateTable
CREATE TABLE "stock_minimo_almacen" (
    "smn_id" SERIAL NOT NULL,
    "smn_almacen_id" INTEGER NOT NULL,
    "smn_medicamento_id" INTEGER NOT NULL,
    "smn_minimo" INTEGER NOT NULL,
    "smn_maximo" INTEGER,

    CONSTRAINT "stock_minimo_almacen_pkey" PRIMARY KEY ("smn_id"),
    CONSTRAINT "stock_minimo_valores_validos" CHECK ("smn_minimo" >= 0 AND ("smn_maximo" IS NULL OR "smn_maximo" >= "smn_minimo"))
);

-- CreateIndex
CREATE UNIQUE INDEX "bajas_cabecera_baj_codigo_key" ON "bajas_cabecera"("baj_codigo");

-- CreateIndex
CREATE INDEX "bajas_cabecera_baj_almacen_id_baj_fecha_idx" ON "bajas_cabecera"("baj_almacen_id", "baj_fecha");

-- CreateIndex
CREATE UNIQUE INDEX "stock_minimo_alm_med_key" ON "stock_minimo_almacen"("smn_almacen_id", "smn_medicamento_id");

-- AddForeignKey
ALTER TABLE "bajas_cabecera" ADD CONSTRAINT "bajas_cabecera_baj_almacen_id_fkey" FOREIGN KEY ("baj_almacen_id") REFERENCES "almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bajas_detalle" ADD CONSTRAINT "bajas_detalle_bjd_cabecera_id_fkey" FOREIGN KEY ("bjd_cabecera_id") REFERENCES "bajas_cabecera"("baj_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bajas_detalle" ADD CONSTRAINT "bajas_detalle_bjd_medicamento_id_fkey" FOREIGN KEY ("bjd_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bajas_detalle" ADD CONSTRAINT "bajas_detalle_bjd_lote_id_fkey" FOREIGN KEY ("bjd_lote_id") REFERENCES "lotes_almacen"("lta_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_minimo_almacen" ADD CONSTRAINT "stock_minimo_almacen_smn_almacen_id_fkey" FOREIGN KEY ("smn_almacen_id") REFERENCES "almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_minimo_almacen" ADD CONSTRAINT "stock_minimo_almacen_smn_medicamento_id_fkey" FOREIGN KEY ("smn_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE RESTRICT ON UPDATE CASCADE;
