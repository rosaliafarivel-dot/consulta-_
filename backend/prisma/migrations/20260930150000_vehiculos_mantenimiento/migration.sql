-- Gestión de vehículos: mantenimiento, talleres y repuestos (fase 2).
-- Integrado desde el módulo PHP/MySQL "modulovehiculos" (M4 Mantenimiento).

-- CreateTable
CREATE TABLE "talleres" (
    "tlv_id" SERIAL NOT NULL,
    "tlv_nombre" TEXT NOT NULL,
    "tlv_tipo" TEXT NOT NULL DEFAULT 'interno',
    "tlv_empresa_externa" TEXT,
    "tlv_especialidad" TEXT,
    "tlv_telefono" TEXT,
    "tlv_estado" TEXT NOT NULL DEFAULT 'activo',
    "tlv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tlv_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "talleres_pkey" PRIMARY KEY ("tlv_id")
);

-- CreateTable
CREATE TABLE "repuestos" (
    "rpv_id" SERIAL NOT NULL,
    "rpv_codigo" TEXT NOT NULL,
    "rpv_nombre" TEXT NOT NULL,
    "rpv_categoria" TEXT,
    "rpv_tipo_vehiculo" TEXT,
    "rpv_ubicacion" TEXT,
    "rpv_stock_actual" INTEGER NOT NULL DEFAULT 0,
    "rpv_stock_minimo" INTEGER NOT NULL DEFAULT 0,
    "rpv_costo_unitario" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "rpv_estado" TEXT NOT NULL DEFAULT 'activo',
    "rpv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rpv_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "repuestos_pkey" PRIMARY KEY ("rpv_id")
);

-- CreateTable
CREATE TABLE "mantenimientos" (
    "mtv_id" SERIAL NOT NULL,
    "mtv_vehiculo_id" INTEGER NOT NULL,
    "mtv_taller_id" INTEGER NOT NULL,
    "mtv_tipo" TEXT NOT NULL,
    "mtv_descripcion" VARCHAR(1000) NOT NULL,
    "mtv_fecha_ingreso" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mtv_kilometraje_ingreso" INTEGER NOT NULL,
    "mtv_fecha_salida" TIMESTAMP(3),
    "mtv_costo_mano_obra" DECIMAL(10,2),
    "mtv_estado" TEXT NOT NULL DEFAULT 'en_proceso',
    "mtv_usuario_registro_id" INTEGER NOT NULL,
    "mtv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mtv_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mantenimientos_pkey" PRIMARY KEY ("mtv_id")
);

-- CreateTable
CREATE TABLE "mantenimiento_repuestos" (
    "mrv_mantenimiento_id" INTEGER NOT NULL,
    "mrv_repuesto_id" INTEGER NOT NULL,
    "mrv_cantidad" INTEGER NOT NULL,
    "mrv_costo_unitario_momento" DECIMAL(10,2) NOT NULL,
    "mrv_usuario_registro_id" INTEGER NOT NULL,
    "mrv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mantenimiento_repuestos_pkey" PRIMARY KEY ("mrv_mantenimiento_id","mrv_repuesto_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "repuestos_rpv_codigo_key" ON "repuestos"("rpv_codigo");

-- CreateIndex
CREATE INDEX "mantenimientos_mtv_vehiculo_id_mtv_estado_idx" ON "mantenimientos"("mtv_vehiculo_id", "mtv_estado");

-- CreateIndex
CREATE INDEX "mantenimientos_mtv_estado_mtv_fecha_ingreso_idx" ON "mantenimientos"("mtv_estado", "mtv_fecha_ingreso");

-- AddForeignKey
ALTER TABLE "mantenimientos" ADD CONSTRAINT "mantenimientos_mtv_vehiculo_id_fkey" FOREIGN KEY ("mtv_vehiculo_id") REFERENCES "vehiculos"("veh_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mantenimientos" ADD CONSTRAINT "mantenimientos_mtv_taller_id_fkey" FOREIGN KEY ("mtv_taller_id") REFERENCES "talleres"("tlv_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mantenimiento_repuestos" ADD CONSTRAINT "mantenimiento_repuestos_mrv_mantenimiento_id_fkey" FOREIGN KEY ("mrv_mantenimiento_id") REFERENCES "mantenimientos"("mtv_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mantenimiento_repuestos" ADD CONSTRAINT "mantenimiento_repuestos_mrv_repuesto_id_fkey" FOREIGN KEY ("mrv_repuesto_id") REFERENCES "repuestos"("rpv_id") ON DELETE RESTRICT ON UPDATE CASCADE;
