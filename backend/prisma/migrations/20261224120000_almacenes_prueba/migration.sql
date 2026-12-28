-- CreateTable
CREATE TABLE "alp_gestiones" (
    "sede_establecimiento_id" INTEGER,
    "alg_id" SERIAL NOT NULL,
    "alg_anio" INTEGER NOT NULL,
    "alg_creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alg_cerrada_en" TIMESTAMP(3),
    "alg_cerrada_por" TEXT,

    CONSTRAINT "alp_gestiones_pkey" PRIMARY KEY ("alg_id")
);

-- CreateTable
CREATE TABLE "alp_productos" (
    "sede_establecimiento_id" INTEGER,
    "alpr_id" SERIAL NOT NULL,
    "alpr_codigo" TEXT NOT NULL,
    "alpr_nombre" TEXT NOT NULL,
    "alpr_unidad" TEXT NOT NULL,
    "alpr_partida" TEXT NOT NULL,
    "alpr_familia" TEXT NOT NULL,
    "alpr_precio" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "alpr_stock_minimo" DECIMAL(14,3),
    "alpr_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alp_productos_pkey" PRIMARY KEY ("alpr_id")
);

-- CreateTable
CREATE TABLE "alp_existencias" (
    "sede_establecimiento_id" INTEGER,
    "ale_id" SERIAL NOT NULL,
    "ale_producto_id" INTEGER NOT NULL,
    "ale_gestion" INTEGER NOT NULL,
    "ale_saldo_inicial" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "ale_saldo_inicial_bs" DECIMAL(20,6) NOT NULL DEFAULT 0,
    "ale_existencia" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "ale_valor" DECIMAL(20,6) NOT NULL DEFAULT 0,

    CONSTRAINT "alp_existencias_pkey" PRIMARY KEY ("ale_id")
);

-- CreateTable
CREATE TABLE "alp_lotes" (
    "sede_establecimiento_id" INTEGER,
    "alo_id" SERIAL NOT NULL,
    "alo_producto_id" INTEGER NOT NULL,
    "alo_codigo" TEXT NOT NULL,
    "alo_fecha_vencimiento" DATE NOT NULL,
    "alo_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "alo_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alp_lotes_pkey" PRIMARY KEY ("alo_id")
);

-- CreateTable
CREATE TABLE "alp_movimientos" (
    "sede_establecimiento_id" INTEGER,
    "almv_id" SERIAL NOT NULL,
    "almv_producto_id" INTEGER NOT NULL,
    "almv_gestion" INTEGER NOT NULL,
    "almv_tipo" TEXT NOT NULL,
    "almv_cantidad" DECIMAL(16,3) NOT NULL,
    "almv_saldo_anterior" DECIMAL(16,3) NOT NULL,
    "almv_saldo_nuevo" DECIMAL(16,3) NOT NULL,
    "almv_referencia" TEXT NOT NULL DEFAULT '',
    "almv_observacion" TEXT NOT NULL DEFAULT '',
    "almv_destino" TEXT NOT NULL DEFAULT '',
    "almv_proveedor" TEXT NOT NULL DEFAULT '',
    "almv_fecha" DATE NOT NULL,
    "almv_usuario_id" INTEGER,
    "almv_usuario" TEXT NOT NULL DEFAULT '',
    "almv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alp_movimientos_pkey" PRIMARY KEY ("almv_id")
);

-- CreateTable
CREATE TABLE "alp_movimiento_lotes" (
    "sede_establecimiento_id" INTEGER,
    "aml_id" SERIAL NOT NULL,
    "aml_movimiento_id" INTEGER NOT NULL,
    "aml_lote_id" INTEGER NOT NULL,
    "aml_cantidad" DECIMAL(16,3) NOT NULL,

    CONSTRAINT "alp_movimiento_lotes_pkey" PRIMARY KEY ("aml_id")
);

-- CreateTable
CREATE TABLE "alp_solicitudes" (
    "sede_establecimiento_id" INTEGER,
    "als_id" SERIAL NOT NULL,
    "als_solicitante_id" INTEGER,
    "als_solicitante" TEXT NOT NULL,
    "als_area" TEXT NOT NULL,
    "als_gestion" INTEGER NOT NULL,
    "als_fecha_solicitud" DATE NOT NULL,
    "als_justificacion" TEXT NOT NULL,
    "als_estado" TEXT NOT NULL,
    "als_creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "als_actualizada_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "alp_solicitudes_pkey" PRIMARY KEY ("als_id")
);

-- CreateTable
CREATE TABLE "alp_solicitud_items" (
    "sede_establecimiento_id" INTEGER,
    "asi_id" SERIAL NOT NULL,
    "asi_solicitud_id" INTEGER NOT NULL,
    "asi_producto_id" INTEGER NOT NULL,
    "asi_cantidad_solicitada" DECIMAL(16,3) NOT NULL,
    "asi_cantidad_verificada" DECIMAL(16,3),
    "asi_cantidad_entregada" DECIMAL(16,3),
    "asi_observacion" TEXT,

    CONSTRAINT "alp_solicitud_items_pkey" PRIMARY KEY ("asi_id")
);

-- CreateTable
CREATE TABLE "alp_solicitud_eventos" (
    "sede_establecimiento_id" INTEGER,
    "asv_id" SERIAL NOT NULL,
    "asv_solicitud_id" INTEGER NOT NULL,
    "asv_usuario_id" INTEGER,
    "asv_usuario" TEXT NOT NULL,
    "asv_etapa" TEXT NOT NULL,
    "asv_accion" TEXT NOT NULL,
    "asv_observacion" TEXT NOT NULL DEFAULT '',
    "asv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alp_solicitud_eventos_pkey" PRIMARY KEY ("asv_id")
);

-- CreateTable
CREATE TABLE "alp_solicitud_archivos" (
    "sede_establecimiento_id" INTEGER,
    "asa_id" SERIAL NOT NULL,
    "asa_solicitud_id" INTEGER NOT NULL,
    "asa_nombre" TEXT NOT NULL,
    "asa_sha256" TEXT NOT NULL,
    "asa_contenido" BYTEA NOT NULL,
    "asa_cargado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alp_solicitud_archivos_pkey" PRIMARY KEY ("asa_id")
);

-- CreateTable
CREATE TABLE "alp_disposiciones" (
    "sede_establecimiento_id" INTEGER,
    "ald_id" SERIAL NOT NULL,
    "ald_lote_id" INTEGER NOT NULL,
    "ald_estado" TEXT NOT NULL DEFAULT 'pendiente_accion',
    "ald_disposicion" TEXT NOT NULL,
    "ald_observacion_nacional" TEXT NOT NULL,
    "ald_observacion_almacen" TEXT,
    "ald_cantidad_ejecutada" DECIMAL(16,3),
    "ald_creada_por_id" INTEGER,
    "ald_creada_por" TEXT NOT NULL,
    "ald_creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ald_ejecutada_por_id" INTEGER,
    "ald_ejecutada_por" TEXT,
    "ald_ejecutada_en" TIMESTAMP(3),

    CONSTRAINT "alp_disposiciones_pkey" PRIMARY KEY ("ald_id")
);

-- CreateTable
CREATE TABLE "alp_funciones" (
    "sede_establecimiento_id" INTEGER,
    "alf_id" SERIAL NOT NULL,
    "alf_usuario_id" INTEGER NOT NULL,
    "alf_funcion" TEXT,
    "alf_puede_importar" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "alp_funciones_pkey" PRIMARY KEY ("alf_id")
);

-- CreateTable
CREATE TABLE "alp_auditoria" (
    "sede_establecimiento_id" INTEGER,
    "ala_id" SERIAL NOT NULL,
    "ala_usuario_id" INTEGER,
    "ala_usuario" TEXT NOT NULL,
    "ala_accion" TEXT NOT NULL,
    "ala_detalle" TEXT NOT NULL,
    "ala_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "alp_auditoria_pkey" PRIMARY KEY ("ala_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "alp_gestiones_sede_anio_key" ON "alp_gestiones"("sede_establecimiento_id", "alg_anio");

-- CreateIndex
CREATE INDEX "alp_productos_partida_idx" ON "alp_productos"("alpr_partida");

-- CreateIndex
CREATE UNIQUE INDEX "alp_productos_sede_codigo_key" ON "alp_productos"("sede_establecimiento_id", "alpr_codigo");

-- CreateIndex
CREATE INDEX "alp_existencias_sede_gestion_idx" ON "alp_existencias"("sede_establecimiento_id", "ale_gestion");

-- CreateIndex
CREATE UNIQUE INDEX "alp_existencias_producto_gestion_key" ON "alp_existencias"("ale_producto_id", "ale_gestion");

-- CreateIndex
CREATE INDEX "alp_lotes_sede_vencimiento_idx" ON "alp_lotes"("sede_establecimiento_id", "alo_fecha_vencimiento");

-- CreateIndex
CREATE UNIQUE INDEX "alp_lotes_producto_codigo_key" ON "alp_lotes"("alo_producto_id", "alo_codigo");

-- CreateIndex
CREATE INDEX "alp_movimientos_kardex_idx" ON "alp_movimientos"("almv_producto_id", "almv_gestion", "almv_fecha", "almv_id");

-- CreateIndex
CREATE INDEX "alp_movimientos_sede_gestion_idx" ON "alp_movimientos"("sede_establecimiento_id", "almv_gestion");

-- CreateIndex
CREATE UNIQUE INDEX "alp_movimiento_lotes_key" ON "alp_movimiento_lotes"("aml_movimiento_id", "aml_lote_id");

-- CreateIndex
CREATE INDEX "alp_solicitudes_sede_estado_idx" ON "alp_solicitudes"("sede_establecimiento_id", "als_estado");

-- CreateIndex
CREATE UNIQUE INDEX "alp_solicitud_items_key" ON "alp_solicitud_items"("asi_solicitud_id", "asi_producto_id");

-- CreateIndex
CREATE INDEX "alp_solicitud_eventos_solicitud_idx" ON "alp_solicitud_eventos"("asv_solicitud_id");

-- CreateIndex
CREATE UNIQUE INDEX "alp_solicitud_archivos_solicitud_key" ON "alp_solicitud_archivos"("asa_solicitud_id");

-- CreateIndex
CREATE UNIQUE INDEX "alp_disposiciones_lote_key" ON "alp_disposiciones"("ald_lote_id");

-- CreateIndex
CREATE INDEX "alp_disposiciones_sede_estado_idx" ON "alp_disposiciones"("sede_establecimiento_id", "ald_estado");

-- CreateIndex
CREATE UNIQUE INDEX "alp_funciones_sede_usuario_key" ON "alp_funciones"("sede_establecimiento_id", "alf_usuario_id");

-- CreateIndex
CREATE INDEX "alp_auditoria_sede_fecha_idx" ON "alp_auditoria"("sede_establecimiento_id", "ala_creado_en");

-- AddForeignKey
ALTER TABLE "alp_existencias" ADD CONSTRAINT "alp_existencias_ale_producto_id_fkey" FOREIGN KEY ("ale_producto_id") REFERENCES "alp_productos"("alpr_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alp_lotes" ADD CONSTRAINT "alp_lotes_alo_producto_id_fkey" FOREIGN KEY ("alo_producto_id") REFERENCES "alp_productos"("alpr_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alp_movimientos" ADD CONSTRAINT "alp_movimientos_almv_producto_id_fkey" FOREIGN KEY ("almv_producto_id") REFERENCES "alp_productos"("alpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alp_movimiento_lotes" ADD CONSTRAINT "alp_movimiento_lotes_aml_movimiento_id_fkey" FOREIGN KEY ("aml_movimiento_id") REFERENCES "alp_movimientos"("almv_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alp_movimiento_lotes" ADD CONSTRAINT "alp_movimiento_lotes_aml_lote_id_fkey" FOREIGN KEY ("aml_lote_id") REFERENCES "alp_lotes"("alo_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alp_solicitud_items" ADD CONSTRAINT "alp_solicitud_items_asi_solicitud_id_fkey" FOREIGN KEY ("asi_solicitud_id") REFERENCES "alp_solicitudes"("als_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alp_solicitud_items" ADD CONSTRAINT "alp_solicitud_items_asi_producto_id_fkey" FOREIGN KEY ("asi_producto_id") REFERENCES "alp_productos"("alpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alp_solicitud_eventos" ADD CONSTRAINT "alp_solicitud_eventos_asv_solicitud_id_fkey" FOREIGN KEY ("asv_solicitud_id") REFERENCES "alp_solicitudes"("als_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alp_solicitud_archivos" ADD CONSTRAINT "alp_solicitud_archivos_asa_solicitud_id_fkey" FOREIGN KEY ("asa_solicitud_id") REFERENCES "alp_solicitudes"("als_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alp_disposiciones" ADD CONSTRAINT "alp_disposiciones_ald_lote_id_fkey" FOREIGN KEY ("ald_lote_id") REFERENCES "alp_lotes"("alo_id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Ninguna existencia puede quedar negativa y los estados son los conocidos.
ALTER TABLE "alp_existencias" ADD CONSTRAINT "alp_existencias_no_negativa" CHECK ("ale_existencia" >= 0);
ALTER TABLE "alp_lotes" ADD CONSTRAINT "alp_lotes_no_negativo" CHECK ("alo_cantidad" >= 0);
ALTER TABLE "alp_movimientos" ADD CONSTRAINT "alp_movimientos_tipo" CHECK ("almv_tipo" IN ('entrada', 'salida') AND "almv_cantidad" > 0);
ALTER TABLE "alp_solicitud_items" ADD CONSTRAINT "alp_solicitud_items_cantidad" CHECK ("asi_cantidad_solicitada" > 0);

-- Sede propietaria de cada registro.
DO $$
DECLARE tabla TEXT;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['alp_gestiones', 'alp_productos', 'alp_existencias', 'alp_lotes', 'alp_movimientos',
    'alp_movimiento_lotes', 'alp_solicitudes', 'alp_solicitud_items', 'alp_solicitud_eventos', 'alp_solicitud_archivos',
    'alp_disposiciones', 'alp_funciones', 'alp_auditoria']
  LOOP
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE', tabla, 'sede_' || tabla || '_fk');
  END LOOP;
END $$;
