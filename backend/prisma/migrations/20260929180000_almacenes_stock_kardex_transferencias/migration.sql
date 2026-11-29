-- Fase 7: almacenes con stock real por lote, kardex, proveedores y transferencias
-- (migrado del módulo PHP «nsiaf»).

-- AlterTable: costo y rack por línea de ingreso (alimentan el lote al confirmar)
ALTER TABLE "ingresos_detalle" ADD COLUMN     "igd_costo_unitario" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "igd_ubicacion_rack" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "proveedores" (
    "prv_id" SERIAL NOT NULL,
    "prv_nombre" TEXT NOT NULL,
    "prv_direccion" TEXT NOT NULL DEFAULT '',
    "prv_telefono" TEXT NOT NULL DEFAULT '',
    "prv_correo" TEXT NOT NULL DEFAULT '',
    "prv_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "proveedores_pkey" PRIMARY KEY ("prv_id")
);

-- CreateTable
CREATE TABLE "lotes_almacen" (
    "lta_id" SERIAL NOT NULL,
    "lta_almacen_id" INTEGER NOT NULL,
    "lta_medicamento_id" INTEGER NOT NULL,
    "lta_proveedor_id" INTEGER,
    "lta_ingreso_detalle_id" INTEGER,
    "lta_lote" TEXT NOT NULL,
    "lta_cantidad_inicial" INTEGER NOT NULL,
    "lta_existencia" INTEGER NOT NULL,
    "lta_costo_unitario" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "lta_fecha_fabricacion" DATE,
    "lta_fecha_vencimiento" DATE NOT NULL,
    "lta_ubicacion_rack" TEXT NOT NULL DEFAULT '',
    "lta_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lotes_almacen_pkey" PRIMARY KEY ("lta_id"),
    CONSTRAINT "lotes_almacen_existencia_no_negativa" CHECK ("lta_existencia" >= 0)
);

-- CreateTable
CREATE TABLE "movimientos_almacen" (
    "mva_id" SERIAL NOT NULL,
    "mva_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mva_almacen_id" INTEGER NOT NULL,
    "mva_medicamento_id" INTEGER NOT NULL,
    "mva_lote_id" INTEGER,
    "mva_tipo" TEXT NOT NULL,
    "mva_cantidad" INTEGER NOT NULL,
    "mva_saldo_lote" INTEGER NOT NULL,
    "mva_documento" TEXT NOT NULL DEFAULT '',
    "mva_usuario" TEXT NOT NULL DEFAULT '',
    "mva_observaciones" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "movimientos_almacen_pkey" PRIMARY KEY ("mva_id")
);

-- CreateTable
CREATE TABLE "transferencias_cabecera" (
    "trc_id" SERIAL NOT NULL,
    "trc_codigo" TEXT NOT NULL,
    "trc_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "trc_almacen_origen_id" INTEGER NOT NULL,
    "trc_almacen_destino_id" INTEGER NOT NULL,
    "trc_usuario" TEXT NOT NULL DEFAULT '',
    "trc_observaciones" TEXT NOT NULL DEFAULT '',
    "trc_estado" TEXT NOT NULL DEFAULT 'completada',

    CONSTRAINT "transferencias_cabecera_pkey" PRIMARY KEY ("trc_id"),
    CONSTRAINT "transferencias_origen_distinto_destino" CHECK ("trc_almacen_origen_id" <> "trc_almacen_destino_id")
);

-- CreateTable
CREATE TABLE "transferencias_detalle" (
    "trt_id" SERIAL NOT NULL,
    "trt_cabecera_id" INTEGER NOT NULL,
    "trt_medicamento_id" INTEGER NOT NULL,
    "trt_lote_origen_id" INTEGER NOT NULL,
    "trt_lote_destino_id" INTEGER NOT NULL,
    "trt_cantidad" INTEGER NOT NULL,
    "trt_costo_unitario" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "transferencias_detalle_pkey" PRIMARY KEY ("trt_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "proveedores_prv_nombre_key" ON "proveedores"("prv_nombre");

-- CreateIndex
CREATE INDEX "lotes_almacen_alm_med_venc_idx" ON "lotes_almacen"("lta_almacen_id", "lta_medicamento_id", "lta_fecha_vencimiento");

-- CreateIndex
CREATE UNIQUE INDEX "lotes_almacen_alm_med_lote_key" ON "lotes_almacen"("lta_almacen_id", "lta_medicamento_id", "lta_lote");

-- CreateIndex
CREATE INDEX "movimientos_almacen_mva_medicamento_id_mva_fecha_idx" ON "movimientos_almacen"("mva_medicamento_id", "mva_fecha");

-- CreateIndex
CREATE INDEX "movimientos_almacen_mva_almacen_id_mva_fecha_idx" ON "movimientos_almacen"("mva_almacen_id", "mva_fecha");

-- CreateIndex
CREATE UNIQUE INDEX "transferencias_cabecera_trc_codigo_key" ON "transferencias_cabecera"("trc_codigo");

-- AddForeignKey
ALTER TABLE "lotes_almacen" ADD CONSTRAINT "lotes_almacen_lta_almacen_id_fkey" FOREIGN KEY ("lta_almacen_id") REFERENCES "almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotes_almacen" ADD CONSTRAINT "lotes_almacen_lta_medicamento_id_fkey" FOREIGN KEY ("lta_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lotes_almacen" ADD CONSTRAINT "lotes_almacen_lta_proveedor_id_fkey" FOREIGN KEY ("lta_proveedor_id") REFERENCES "proveedores"("prv_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_almacen" ADD CONSTRAINT "movimientos_almacen_mva_almacen_id_fkey" FOREIGN KEY ("mva_almacen_id") REFERENCES "almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_almacen" ADD CONSTRAINT "movimientos_almacen_mva_medicamento_id_fkey" FOREIGN KEY ("mva_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_almacen" ADD CONSTRAINT "movimientos_almacen_mva_lote_id_fkey" FOREIGN KEY ("mva_lote_id") REFERENCES "lotes_almacen"("lta_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transferencias_cabecera" ADD CONSTRAINT "transferencias_cabecera_trc_almacen_origen_id_fkey" FOREIGN KEY ("trc_almacen_origen_id") REFERENCES "almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transferencias_cabecera" ADD CONSTRAINT "transferencias_cabecera_trc_almacen_destino_id_fkey" FOREIGN KEY ("trc_almacen_destino_id") REFERENCES "almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transferencias_detalle" ADD CONSTRAINT "transferencias_detalle_trt_cabecera_id_fkey" FOREIGN KEY ("trt_cabecera_id") REFERENCES "transferencias_cabecera"("trc_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transferencias_detalle" ADD CONSTRAINT "transferencias_detalle_trt_medicamento_id_fkey" FOREIGN KEY ("trt_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE RESTRICT ON UPDATE CASCADE;
