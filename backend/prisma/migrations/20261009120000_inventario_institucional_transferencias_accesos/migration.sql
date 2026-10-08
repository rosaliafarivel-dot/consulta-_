-- Inventario Institucional, fase 4: stock mÃ­nimo por almacÃ©n, permisos por almacÃ©n y transferencias entre almacenes.

-- CreateTable
CREATE TABLE "iin_stock_minimos" (
    "smi_id" SERIAL NOT NULL,
    "smi_producto_id" INTEGER NOT NULL,
    "smi_almacen_id" INTEGER NOT NULL,
    "smi_minimo" INTEGER NOT NULL,

    CONSTRAINT "iin_stock_minimos_pkey" PRIMARY KEY ("smi_id")
);

-- CreateTable
CREATE TABLE "iin_usuario_almacenes" (
    "ual_id" SERIAL NOT NULL,
    "ual_usuario_id" INTEGER NOT NULL,
    "ual_almacen_id" INTEGER NOT NULL,

    CONSTRAINT "iin_usuario_almacenes_pkey" PRIMARY KEY ("ual_id")
);

-- CreateTable
CREATE TABLE "iin_transferencias" (
    "trf_id" SERIAL NOT NULL,
    "trf_numero" INTEGER,
    "trf_fecha" DATE NOT NULL,
    "trf_origen_id" INTEGER NOT NULL,
    "trf_destino_id" INTEGER NOT NULL,
    "trf_observaciones" TEXT,
    "trf_estado" TEXT NOT NULL DEFAULT 'ACTIVA',
    "trf_usuario_id" INTEGER NOT NULL,
    "trf_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trf_motivo_anulacion" TEXT,
    "trf_anulada_en" TIMESTAMP(3),
    "trf_anulada_por" INTEGER,

    CONSTRAINT "iin_transferencias_pkey" PRIMARY KEY ("trf_id")
);

-- CreateTable
CREATE TABLE "iin_transferencia_detalles" (
    "tdt_id" SERIAL NOT NULL,
    "tdt_transferencia_id" INTEGER NOT NULL,
    "tdt_lote_origen_id" INTEGER NOT NULL,
    "tdt_lote_destino_id" INTEGER,
    "tdt_cantidad" INTEGER NOT NULL,

    CONSTRAINT "iin_transferencia_detalles_pkey" PRIMARY KEY ("tdt_id")
);

-- AlterTable
ALTER TABLE "iin_lotes" ADD COLUMN "lot_transferencia_id" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "iin_stock_minimos_producto_almacen_key" ON "iin_stock_minimos"("smi_producto_id", "smi_almacen_id");
CREATE UNIQUE INDEX "iin_usuario_almacenes_usuario_almacen_key" ON "iin_usuario_almacenes"("ual_usuario_id", "ual_almacen_id");
CREATE INDEX "iin_usuario_almacenes_usuario_idx" ON "iin_usuario_almacenes"("ual_usuario_id");
CREATE UNIQUE INDEX "iin_transferencias_trf_numero_key" ON "iin_transferencias"("trf_numero");
CREATE INDEX "iin_transferencias_fecha_idx" ON "iin_transferencias"("trf_fecha");
CREATE INDEX "iin_transferencia_detalles_trf_idx" ON "iin_transferencia_detalles"("tdt_transferencia_id");
CREATE INDEX "iin_transferencia_detalles_origen_idx" ON "iin_transferencia_detalles"("tdt_lote_origen_id");

-- AddForeignKey
ALTER TABLE "iin_lotes" ADD CONSTRAINT "iin_lotes_lot_transferencia_id_fkey" FOREIGN KEY ("lot_transferencia_id") REFERENCES "iin_transferencias"("trf_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "iin_stock_minimos" ADD CONSTRAINT "iin_stock_minimos_smi_producto_id_fkey" FOREIGN KEY ("smi_producto_id") REFERENCES "iin_productos"("prd_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iin_stock_minimos" ADD CONSTRAINT "iin_stock_minimos_smi_almacen_id_fkey" FOREIGN KEY ("smi_almacen_id") REFERENCES "iin_almacenes"("alm_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iin_usuario_almacenes" ADD CONSTRAINT "iin_usuario_almacenes_ual_almacen_id_fkey" FOREIGN KEY ("ual_almacen_id") REFERENCES "iin_almacenes"("alm_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iin_transferencias" ADD CONSTRAINT "iin_transferencias_trf_origen_id_fkey" FOREIGN KEY ("trf_origen_id") REFERENCES "iin_almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "iin_transferencias" ADD CONSTRAINT "iin_transferencias_trf_destino_id_fkey" FOREIGN KEY ("trf_destino_id") REFERENCES "iin_almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "iin_transferencia_detalles" ADD CONSTRAINT "iin_transferencia_detalles_tdt_transferencia_id_fkey" FOREIGN KEY ("tdt_transferencia_id") REFERENCES "iin_transferencias"("trf_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iin_transferencia_detalles" ADD CONSTRAINT "iin_transferencia_detalles_tdt_lote_origen_id_fkey" FOREIGN KEY ("tdt_lote_origen_id") REFERENCES "iin_lotes"("lot_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "iin_transferencia_detalles" ADD CONSTRAINT "iin_transferencia_detalles_tdt_lote_destino_id_fkey" FOREIGN KEY ("tdt_lote_destino_id") REFERENCES "iin_lotes"("lot_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Defensa en profundidad (invisibles a Prisma)
ALTER TABLE "iin_stock_minimos" ADD CONSTRAINT "iin_stock_minimos_no_negativo" CHECK ("smi_minimo" >= 0);
ALTER TABLE "iin_transferencias" ADD CONSTRAINT "iin_transferencias_origen_distinto" CHECK ("trf_origen_id" <> "trf_destino_id");
ALTER TABLE "iin_transferencias" ADD CONSTRAINT "iin_transferencias_estado_valido" CHECK ("trf_estado" IN ('ACTIVA', 'ANULADA'));
ALTER TABLE "iin_transferencia_detalles" ADD CONSTRAINT "iin_transferencia_detalles_cantidad_positiva" CHECK ("tdt_cantidad" > 0);
