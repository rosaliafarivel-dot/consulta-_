BEGIN;

-- CreateTable
CREATE TABLE "alm_med_partidas" (
    "ampt_id" SERIAL NOT NULL,
    "ampt_codigo" TEXT NOT NULL,
    "ampt_nombre" TEXT NOT NULL,
    "ampt_estado" TEXT NOT NULL DEFAULT 'activo',
    "ampt_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ampt_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_partidas_pkey" PRIMARY KEY ("ampt_id")
);

-- CreateTable
CREATE TABLE "alm_med_productos" (
    "ampr_id" SERIAL NOT NULL,
    "ampr_codigo" TEXT NOT NULL,
    "ampr_partida_id" INTEGER,
    "ampr_medicamento_core_id" INTEGER,
    "ampr_nombre" TEXT NOT NULL,
    "ampr_tipo_producto" TEXT NOT NULL DEFAULT 'MEDICAMENTO',
    "ampr_grupo_producto" TEXT,
    "ampr_concentracion" TEXT,
    "ampr_forma_farmaceutica" TEXT,
    "ampr_unidad_presentacion" TEXT,
    "ampr_stock_minimo" INTEGER NOT NULL DEFAULT 0,
    "ampr_descripcion" TEXT,
    "ampr_estado" TEXT NOT NULL DEFAULT 'activo',
    "ampr_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ampr_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_productos_pkey" PRIMARY KEY ("ampr_id")
);

-- CreateTable
CREATE TABLE "alm_med_proveedores" (
    "ampv_id" SERIAL NOT NULL,
    "ampv_nombre" TEXT NOT NULL,
    "ampv_nit" TEXT,
    "ampv_contacto" TEXT,
    "ampv_telefono" TEXT,
    "ampv_direccion" TEXT,
    "ampv_estado" TEXT NOT NULL DEFAULT 'activo',
    "ampv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ampv_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_proveedores_pkey" PRIMARY KEY ("ampv_id")
);

-- CreateTable
CREATE TABLE "alm_med_unidades_destino" (
    "sede_establecimiento_id" INTEGER,
    "amud_id" SERIAL NOT NULL,
    "amud_nombre" TEXT NOT NULL,
    "amud_sigla" TEXT,
    "amud_tipo" TEXT NOT NULL DEFAULT 'UNIDAD_SOLICITANTE',
    "amud_estado" TEXT NOT NULL DEFAULT 'activo',
    "amud_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amud_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_unidades_destino_pkey" PRIMARY KEY ("amud_id")
);

-- CreateTable
CREATE TABLE "alm_med_solicitantes" (
    "sede_establecimiento_id" INTEGER,
    "amsl_id" SERIAL NOT NULL,
    "amsl_nombre" TEXT NOT NULL,
    "amsl_cargo" TEXT,
    "amsl_estado" TEXT NOT NULL DEFAULT 'activo',
    "amsl_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amsl_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_solicitantes_pkey" PRIMARY KEY ("amsl_id")
);

-- CreateTable
CREATE TABLE "alm_med_ingresos" (
    "sede_establecimiento_id" INTEGER,
    "amin_id" SERIAL NOT NULL,
    "amin_proveedor_id" INTEGER NOT NULL,
    "amin_usuario_id" INTEGER,
    "amin_almacen" TEXT NOT NULL DEFAULT 'REGIONAL LA PAZ',
    "amin_fecha_ingreso" DATE NOT NULL,
    "amin_numero_nota" TEXT NOT NULL,
    "amin_correlativo_anual" INTEGER,
    "amin_numero_remision" TEXT,
    "amin_numero_factura" TEXT,
    "amin_numero_orden_compra" TEXT,
    "amin_tipo_ingreso" TEXT NOT NULL DEFAULT 'compra_local',
    "amin_observacion" TEXT,
    "amin_recibido_por" TEXT NOT NULL,
    "amin_autorizado_por" TEXT NOT NULL DEFAULT 'CAJA DE SALUD DE CAMINOS Y R.A.',
    "amin_editado" BOOLEAN NOT NULL DEFAULT false,
    "amin_estado" TEXT NOT NULL DEFAULT 'ACTIVO',
    "amin_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amin_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_ingresos_pkey" PRIMARY KEY ("amin_id")
);

-- CreateTable
CREATE TABLE "alm_med_lotes" (
    "sede_establecimiento_id" INTEGER,
    "amlt_id" SERIAL NOT NULL,
    "amlt_producto_id" INTEGER NOT NULL,
    "amlt_ingreso_id" INTEGER,
    "amlt_proveedor_id" INTEGER NOT NULL,
    "amlt_codigo_lote" TEXT NOT NULL,
    "amlt_fecha_vencimiento" DATE,
    "amlt_cantidad_inicial" INTEGER NOT NULL,
    "amlt_cantidad_actual" INTEGER NOT NULL,
    "amlt_precio_unitario" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "amlt_importe_total" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amlt_es_reembolso" BOOLEAN NOT NULL DEFAULT false,
    "amlt_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amlt_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_lotes_pkey" PRIMARY KEY ("amlt_id")
);

-- CreateTable
CREATE TABLE "alm_med_salidas" (
    "sede_establecimiento_id" INTEGER,
    "amsa_id" SERIAL NOT NULL,
    "amsa_fecha_salida" DATE NOT NULL,
    "amsa_almacen_origen" TEXT NOT NULL DEFAULT 'REGIONAL LA PAZ',
    "amsa_numero_salida" INTEGER NOT NULL,
    "amsa_numero_pedido" TEXT,
    "amsa_unidad_destino_id" INTEGER NOT NULL,
    "amsa_solicitado_por" TEXT NOT NULL,
    "amsa_entregado_a" TEXT,
    "amsa_observaciones" TEXT,
    "amsa_estado" TEXT NOT NULL DEFAULT 'ACTIVA',
    "amsa_tipo_salida" TEXT NOT NULL DEFAULT 'normal',
    "amsa_movimiento_origen_id" INTEGER,
    "amsa_usuario_id" INTEGER,
    "amsa_editado" BOOLEAN NOT NULL DEFAULT false,
    "amsa_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amsa_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_salidas_pkey" PRIMARY KEY ("amsa_id")
);

-- CreateTable
CREATE TABLE "alm_med_detalle_salidas" (
    "sede_establecimiento_id" INTEGER,
    "amds_id" SERIAL NOT NULL,
    "amds_salida_id" INTEGER NOT NULL,
    "amds_lote_id" INTEGER NOT NULL,
    "amds_cantidad" INTEGER NOT NULL,
    "amds_precio_unitario_reembolso" DECIMAL(14,6),
    "amds_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amds_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_detalle_salidas_pkey" PRIMARY KEY ("amds_id")
);

-- CreateTable
CREATE TABLE "alm_med_cierres_mensuales" (
    "sede_establecimiento_id" INTEGER,
    "amcm_id" SERIAL NOT NULL,
    "amcm_almacen" TEXT NOT NULL DEFAULT 'REGIONAL LA PAZ',
    "amcm_periodo" DATE NOT NULL,
    "amcm_fecha_desde" DATE NOT NULL,
    "amcm_fecha_hasta" DATE NOT NULL,
    "amcm_usuario_id" INTEGER,
    "amcm_estado" TEXT NOT NULL DEFAULT 'CERRADO',
    "amcm_total_items" INTEGER NOT NULL DEFAULT 0,
    "amcm_importe_saldo_anterior" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcm_importe_ingresos_transferencia" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcm_importe_ingresos_compra_local" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcm_importe_total_ingresos" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcm_importe_egresos" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcm_importe_saldo_mes" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcm_observacion" TEXT,
    "amcm_cerrado_en" TIMESTAMP(3),
    "amcm_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amcm_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_cierres_mensuales_pkey" PRIMARY KEY ("amcm_id")
);

-- CreateTable
CREATE TABLE "alm_med_cierre_mensual_detalles" (
    "sede_establecimiento_id" INTEGER,
    "amcd_id" SERIAL NOT NULL,
    "amcd_cierre_mensual_id" INTEGER NOT NULL,
    "amcd_producto_id" INTEGER,
    "amcd_partida_codigo" TEXT,
    "amcd_codigo" TEXT,
    "amcd_descripcion" TEXT NOT NULL,
    "amcd_forma_farmaceutica" TEXT,
    "amcd_grupo_producto" TEXT,
    "amcd_saldo_anterior_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "amcd_saldo_anterior_precio" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "amcd_saldo_anterior_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcd_transferencia_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "amcd_transferencia_precio" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "amcd_transferencia_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcd_compra_local_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "amcd_compra_local_precio" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "amcd_compra_local_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcd_total_ingresos_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "amcd_total_ingresos_precio" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "amcd_total_ingresos_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcd_egreso_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "amcd_egreso_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcd_saldo_mes_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "amcd_saldo_mes_precio" DECIMAL(14,6) NOT NULL DEFAULT 0,
    "amcd_saldo_mes_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "amcd_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amcd_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alm_med_cierre_mensual_detalles_pkey" PRIMARY KEY ("amcd_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "alm_med_partidas_ampt_codigo_key" ON "alm_med_partidas"("ampt_codigo");

-- CreateIndex
CREATE UNIQUE INDEX "alm_med_productos_ampr_codigo_key" ON "alm_med_productos"("ampr_codigo");

-- CreateIndex
CREATE INDEX "alm_med_productos_partida_idx" ON "alm_med_productos"("ampr_partida_id");

-- CreateIndex
CREATE INDEX "alm_med_productos_grupo_idx" ON "alm_med_productos"("ampr_grupo_producto");

-- CreateIndex
CREATE UNIQUE INDEX "alm_med_proveedores_ampv_nombre_key" ON "alm_med_proveedores"("ampv_nombre");

-- CreateIndex
CREATE INDEX "sede_alm_med_unidades_destino_idx" ON "alm_med_unidades_destino"("sede_establecimiento_id");

-- CreateIndex
CREATE INDEX "sede_alm_med_solicitantes_idx" ON "alm_med_solicitantes"("sede_establecimiento_id");

-- CreateIndex
CREATE INDEX "alm_med_solicitantes_nombre_idx" ON "alm_med_solicitantes"("amsl_nombre");

-- CreateIndex
CREATE INDEX "sede_alm_med_ingresos_idx" ON "alm_med_ingresos"("sede_establecimiento_id");

-- CreateIndex
CREATE INDEX "alm_med_ingresos_fecha_idx" ON "alm_med_ingresos"("amin_fecha_ingreso");

-- CreateIndex
CREATE INDEX "sede_alm_med_lotes_idx" ON "alm_med_lotes"("sede_establecimiento_id");

-- CreateIndex
CREATE INDEX "alm_med_lotes_stock_idx" ON "alm_med_lotes"("amlt_producto_id", "amlt_es_reembolso", "amlt_cantidad_actual");

-- CreateIndex
CREATE INDEX "alm_med_lotes_ingreso_idx" ON "alm_med_lotes"("amlt_ingreso_id");

-- CreateIndex
CREATE INDEX "sede_alm_med_salidas_idx" ON "alm_med_salidas"("sede_establecimiento_id");

-- CreateIndex
CREATE INDEX "alm_med_salidas_fecha_idx" ON "alm_med_salidas"("amsa_fecha_salida");

-- CreateIndex
CREATE INDEX "alm_med_salidas_origen_idx" ON "alm_med_salidas"("amsa_movimiento_origen_id");

-- CreateIndex
CREATE INDEX "sede_alm_med_detalle_salidas_idx" ON "alm_med_detalle_salidas"("sede_establecimiento_id");

-- CreateIndex
CREATE INDEX "alm_med_detalle_salidas_salida_idx" ON "alm_med_detalle_salidas"("amds_salida_id");

-- CreateIndex
CREATE INDEX "alm_med_detalle_salidas_lote_idx" ON "alm_med_detalle_salidas"("amds_lote_id");

-- CreateIndex
CREATE INDEX "sede_alm_med_cierres_mensuales_idx" ON "alm_med_cierres_mensuales"("sede_establecimiento_id");

-- CreateIndex
CREATE UNIQUE INDEX "alm_med_cierres_sede_periodo_uq" ON "alm_med_cierres_mensuales"("sede_establecimiento_id", "amcm_periodo");

-- CreateIndex
CREATE INDEX "sede_alm_med_cierre_detalles_idx" ON "alm_med_cierre_mensual_detalles"("sede_establecimiento_id");

-- CreateIndex
CREATE INDEX "alm_med_cierre_detalles_cierre_codigo_idx" ON "alm_med_cierre_mensual_detalles"("amcd_cierre_mensual_id", "amcd_codigo");

-- CreateIndex
CREATE INDEX "alm_med_cierre_detalles_producto_idx" ON "alm_med_cierre_mensual_detalles"("amcd_producto_id");

-- AddForeignKey
ALTER TABLE "alm_med_productos" ADD CONSTRAINT "alm_med_productos_ampr_partida_id_fkey" FOREIGN KEY ("ampr_partida_id") REFERENCES "alm_med_partidas"("ampt_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_productos" ADD CONSTRAINT "alm_med_productos_ampr_medicamento_core_id_fkey" FOREIGN KEY ("ampr_medicamento_core_id") REFERENCES "medicamentos"("mdm_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_unidades_destino" ADD CONSTRAINT "alm_med_unidades_destino_sede_establecimiento_id_fkey" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_solicitantes" ADD CONSTRAINT "alm_med_solicitantes_sede_establecimiento_id_fkey" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_ingresos" ADD CONSTRAINT "alm_med_ingresos_sede_establecimiento_id_fkey" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_ingresos" ADD CONSTRAINT "alm_med_ingresos_amin_proveedor_id_fkey" FOREIGN KEY ("amin_proveedor_id") REFERENCES "alm_med_proveedores"("ampv_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_ingresos" ADD CONSTRAINT "alm_med_ingresos_amin_usuario_id_fkey" FOREIGN KEY ("amin_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_lotes" ADD CONSTRAINT "alm_med_lotes_sede_establecimiento_id_fkey" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_lotes" ADD CONSTRAINT "alm_med_lotes_amlt_producto_id_fkey" FOREIGN KEY ("amlt_producto_id") REFERENCES "alm_med_productos"("ampr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_lotes" ADD CONSTRAINT "alm_med_lotes_amlt_ingreso_id_fkey" FOREIGN KEY ("amlt_ingreso_id") REFERENCES "alm_med_ingresos"("amin_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_lotes" ADD CONSTRAINT "alm_med_lotes_amlt_proveedor_id_fkey" FOREIGN KEY ("amlt_proveedor_id") REFERENCES "alm_med_proveedores"("ampv_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_salidas" ADD CONSTRAINT "alm_med_salidas_sede_establecimiento_id_fkey" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_salidas" ADD CONSTRAINT "alm_med_salidas_amsa_unidad_destino_id_fkey" FOREIGN KEY ("amsa_unidad_destino_id") REFERENCES "alm_med_unidades_destino"("amud_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_salidas" ADD CONSTRAINT "alm_med_salidas_amsa_movimiento_origen_id_fkey" FOREIGN KEY ("amsa_movimiento_origen_id") REFERENCES "alm_med_ingresos"("amin_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_salidas" ADD CONSTRAINT "alm_med_salidas_amsa_usuario_id_fkey" FOREIGN KEY ("amsa_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_detalle_salidas" ADD CONSTRAINT "alm_med_detalle_salidas_sede_establecimiento_id_fkey" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_detalle_salidas" ADD CONSTRAINT "alm_med_detalle_salidas_amds_salida_id_fkey" FOREIGN KEY ("amds_salida_id") REFERENCES "alm_med_salidas"("amsa_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_detalle_salidas" ADD CONSTRAINT "alm_med_detalle_salidas_amds_lote_id_fkey" FOREIGN KEY ("amds_lote_id") REFERENCES "alm_med_lotes"("amlt_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_cierres_mensuales" ADD CONSTRAINT "alm_med_cierres_mensuales_sede_establecimiento_id_fkey" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_cierres_mensuales" ADD CONSTRAINT "alm_med_cierres_mensuales_amcm_usuario_id_fkey" FOREIGN KEY ("amcm_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_cierre_mensual_detalles" ADD CONSTRAINT "alm_med_cierre_mensual_detalles_sede_establecimiento_id_fkey" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_cierre_mensual_detalles" ADD CONSTRAINT "alm_med_cierre_mensual_detalles_amcd_cierre_mensual_id_fkey" FOREIGN KEY ("amcd_cierre_mensual_id") REFERENCES "alm_med_cierres_mensuales"("amcm_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alm_med_cierre_mensual_detalles" ADD CONSTRAINT "alm_med_cierre_mensual_detalles_amcd_producto_id_fkey" FOREIGN KEY ("amcd_producto_id") REFERENCES "alm_med_productos"("ampr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Correlativos anuales de ingreso y mensuales de salida dentro de cada sede.
CREATE UNIQUE INDEX "alm_med_ingresos_sede_nota_uq"
    ON "alm_med_ingresos" ("sede_establecimiento_id", (EXTRACT(YEAR FROM "amin_fecha_ingreso")), "amin_numero_nota");
CREATE UNIQUE INDEX "alm_med_ingresos_sede_correlativo_uq"
    ON "alm_med_ingresos" ("sede_establecimiento_id", (EXTRACT(YEAR FROM "amin_fecha_ingreso")), "amin_correlativo_anual");
CREATE UNIQUE INDEX "alm_med_salidas_sede_numero_uq"
    ON "alm_med_salidas" ("sede_establecimiento_id", (EXTRACT(YEAR FROM "amsa_fecha_salida")), (EXTRACT(MONTH FROM "amsa_fecha_salida")), "amsa_numero_salida");

COMMIT;
