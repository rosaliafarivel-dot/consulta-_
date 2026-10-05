-- Fase 7c: toma de inventario físico por almacén (conteo, diferencias y ajuste por kardex).

-- CreateTable
CREATE TABLE "inventarios_fisicos_cabecera" (
    "ifc_id" SERIAL NOT NULL,
    "ifc_codigo" TEXT NOT NULL,
    "ifc_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ifc_almacen_id" INTEGER NOT NULL,
    "ifc_estado" TEXT NOT NULL DEFAULT 'abierto',
    "ifc_ciego" BOOLEAN NOT NULL DEFAULT false,
    "ifc_observaciones" TEXT NOT NULL DEFAULT '',
    "ifc_usuario" TEXT NOT NULL DEFAULT '',
    "ifc_cerrado_en" TIMESTAMP(3),
    "ifc_cerrado_por" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "inventarios_fisicos_cabecera_pkey" PRIMARY KEY ("ifc_id")
);

-- CreateTable
CREATE TABLE "inventarios_fisicos_detalle" (
    "ifd_id" SERIAL NOT NULL,
    "ifd_cabecera_id" INTEGER NOT NULL,
    "ifd_lote_id" INTEGER NOT NULL,
    "ifd_medicamento_id" INTEGER NOT NULL,
    "ifd_existencia_sistema" INTEGER NOT NULL,
    "ifd_existencia_contada" INTEGER,
    "ifd_costo_unitario" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "ifd_observaciones" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "inventarios_fisicos_detalle_pkey" PRIMARY KEY ("ifd_id"),
    CONSTRAINT "inv_fisico_contada_no_negativa" CHECK ("ifd_existencia_contada" IS NULL OR "ifd_existencia_contada" >= 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "inventarios_fisicos_cabecera_ifc_codigo_key" ON "inventarios_fisicos_cabecera"("ifc_codigo");

-- CreateIndex
CREATE INDEX "inventarios_fisicos_cabecera_ifc_almacen_id_ifc_estado_idx" ON "inventarios_fisicos_cabecera"("ifc_almacen_id", "ifc_estado");

-- CreateIndex
CREATE UNIQUE INDEX "inv_fisico_det_cab_lote_key" ON "inventarios_fisicos_detalle"("ifd_cabecera_id", "ifd_lote_id");

-- Un almacén solo puede tener UN inventario abierto a la vez (garantiza la regla incluso con dos usuarios a la vez).
CREATE UNIQUE INDEX "inv_fisico_un_abierto_por_almacen" ON "inventarios_fisicos_cabecera"("ifc_almacen_id") WHERE "ifc_estado" = 'abierto';

-- AddForeignKey
ALTER TABLE "inventarios_fisicos_cabecera" ADD CONSTRAINT "inventarios_fisicos_cabecera_ifc_almacen_id_fkey" FOREIGN KEY ("ifc_almacen_id") REFERENCES "almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventarios_fisicos_detalle" ADD CONSTRAINT "inventarios_fisicos_detalle_ifd_cabecera_id_fkey" FOREIGN KEY ("ifd_cabecera_id") REFERENCES "inventarios_fisicos_cabecera"("ifc_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventarios_fisicos_detalle" ADD CONSTRAINT "inventarios_fisicos_detalle_ifd_lote_id_fkey" FOREIGN KEY ("ifd_lote_id") REFERENCES "lotes_almacen"("lta_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventarios_fisicos_detalle" ADD CONSTRAINT "inventarios_fisicos_detalle_ifd_medicamento_id_fkey" FOREIGN KEY ("ifd_medicamento_id") REFERENCES "medicamentos"("mdm_id") ON DELETE RESTRICT ON UPDATE CASCADE;
