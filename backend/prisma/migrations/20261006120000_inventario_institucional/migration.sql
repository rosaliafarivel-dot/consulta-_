-- MÃ³dulo Inventario Institucional: catÃ¡logo (partidas/productos), proveedores, unidades
-- solicitantes, ingresos con lote, salidas, kardex y cierre mensual.
-- Portado del mÃ³dulo PHP/Laravel Â«inventario-cajasaludÂ». Escrita siguiendo el formato de
-- Prisma: tras aÃ±adir inventario-institucional.prisma a schema.prisma, `npx prisma migrate dev`
-- no debe proponer cambios adicionales (los CHECK y el Ã­ndice por lower() son invisibles a Prisma).

-- CreateTable
CREATE TABLE "iin_partidas" (
    "par_id" SERIAL NOT NULL,
    "par_codigo" TEXT NOT NULL,
    "par_nombre" TEXT NOT NULL,
    "par_activo" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "iin_partidas_pkey" PRIMARY KEY ("par_id")
);

-- CreateTable
CREATE TABLE "iin_productos" (
    "prd_id" SERIAL NOT NULL,
    "prd_codigo" TEXT NOT NULL,
    "prd_partida_id" INTEGER,
    "prd_nombre" TEXT NOT NULL,
    "prd_tipo_producto" TEXT NOT NULL DEFAULT 'MEDICAMENTOS E INSUMOS MEDICOS',
    "prd_grupo_producto" TEXT,
    "prd_concentracion" TEXT,
    "prd_forma_farmaceutica" TEXT,
    "prd_unidad_presentacion" TEXT NOT NULL DEFAULT 'Unidad',
    "prd_stock_minimo" INTEGER NOT NULL DEFAULT 0,
    "prd_descripcion" TEXT,
    "prd_activo" BOOLEAN NOT NULL DEFAULT true,
    "prd_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prd_actualizado_en" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "iin_productos_pkey" PRIMARY KEY ("prd_id")
);

-- CreateTable
CREATE TABLE "iin_proveedores" (
    "prv_id" SERIAL NOT NULL,
    "prv_nombre" TEXT NOT NULL,
    "prv_nit" TEXT,
    "prv_contacto" TEXT,
    "prv_telefono" TEXT,
    "prv_direccion" TEXT,
    "prv_activo" BOOLEAN NOT NULL DEFAULT true,
    "prv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "iin_proveedores_pkey" PRIMARY KEY ("prv_id")
);

-- CreateTable
CREATE TABLE "iin_unidades" (
    "uni_id" SERIAL NOT NULL,
    "uni_nombre" TEXT NOT NULL,
    "uni_sigla" TEXT,
    "uni_tipo" TEXT,
    "uni_activo" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "iin_unidades_pkey" PRIMARY KEY ("uni_id")
);

-- CreateTable
CREATE TABLE "iin_ingresos" (
    "ing_id" SERIAL NOT NULL,
    "ing_proveedor_id" INTEGER NOT NULL,
    "ing_usuario_id" INTEGER,
    "ing_almacen" TEXT NOT NULL,
    "ing_fecha_ingreso" DATE NOT NULL,
    "ing_numero_nota" TEXT,
    "ing_numero_remision" TEXT,
    "ing_numero_factura" TEXT,
    "ing_numero_orden_compra" TEXT,
    "ing_tipo_ingreso" TEXT NOT NULL DEFAULT 'compra_local',
    "ing_observacion" TEXT,
    "ing_recibido_por" TEXT NOT NULL,
    "ing_autorizado_por" TEXT NOT NULL DEFAULT 'CAJA NACIONAL DE CAMINOS',
    "ing_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "iin_ingresos_pkey" PRIMARY KEY ("ing_id")
);

-- CreateTable
CREATE TABLE "iin_lotes" (
    "lot_id" SERIAL NOT NULL,
    "lot_producto_id" INTEGER NOT NULL,
    "lot_ingreso_id" INTEGER,
    "lot_proveedor_id" INTEGER,
    "lot_codigo" TEXT NOT NULL,
    "lot_fecha_vencimiento" DATE,
    "lot_cantidad_inicial" INTEGER NOT NULL,
    "lot_cantidad_actual" INTEGER NOT NULL,
    "lot_precio_unitario" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "lot_importe_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "lot_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "iin_lotes_pkey" PRIMARY KEY ("lot_id")
);

-- CreateTable
CREATE TABLE "iin_salidas" (
    "sal_id" SERIAL NOT NULL,
    "sal_numero" INTEGER,
    "sal_fecha" DATE NOT NULL,
    "sal_almacen_origen" TEXT NOT NULL,
    "sal_numero_pedido" TEXT,
    "sal_unidad_id" INTEGER NOT NULL,
    "sal_solicitado_por" TEXT NOT NULL,
    "sal_entregado_a" TEXT,
    "sal_observaciones" TEXT,
    "sal_estado" TEXT NOT NULL DEFAULT 'ACTIVA',
    "sal_usuario_id" INTEGER NOT NULL,
    "sal_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "iin_salidas_pkey" PRIMARY KEY ("sal_id")
);

-- CreateTable
CREATE TABLE "iin_salida_detalles" (
    "sdt_id" SERIAL NOT NULL,
    "sdt_salida_id" INTEGER NOT NULL,
    "sdt_lote_id" INTEGER NOT NULL,
    "sdt_cantidad" INTEGER NOT NULL,
    CONSTRAINT "iin_salida_detalles_pkey" PRIMARY KEY ("sdt_id")
);

-- CreateTable
CREATE TABLE "iin_cierres" (
    "cie_id" SERIAL NOT NULL,
    "cie_almacen" TEXT NOT NULL DEFAULT 'REGIONAL LA PAZ',
    "cie_periodo" DATE NOT NULL,
    "cie_fecha_desde" DATE NOT NULL,
    "cie_fecha_hasta" DATE NOT NULL,
    "cie_usuario_id" INTEGER,
    "cie_estado" TEXT NOT NULL DEFAULT 'CERRADO',
    "cie_total_items" INTEGER NOT NULL DEFAULT 0,
    "cie_importe_saldo_anterior" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cie_importe_ing_transferencia" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cie_importe_ing_compra_local" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cie_importe_total_ingresos" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cie_importe_egresos" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cie_importe_saldo_mes" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cie_observacion" TEXT,
    "cie_cerrado_en" TIMESTAMP(3),
    "cie_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "iin_cierres_pkey" PRIMARY KEY ("cie_id")
);

-- CreateTable
CREATE TABLE "iin_cierre_detalles" (
    "cid_id" SERIAL NOT NULL,
    "cid_cierre_id" INTEGER NOT NULL,
    "cid_producto_id" INTEGER,
    "cid_partida_codigo" TEXT,
    "cid_codigo" TEXT,
    "cid_descripcion" TEXT NOT NULL,
    "cid_forma_farmaceutica" TEXT,
    "cid_grupo_producto" TEXT,
    "cid_saldo_ant_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "cid_saldo_ant_precio" DECIMAL(16,6) NOT NULL DEFAULT 0,
    "cid_saldo_ant_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cid_transf_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "cid_transf_precio" DECIMAL(16,6) NOT NULL DEFAULT 0,
    "cid_transf_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cid_compra_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "cid_compra_precio" DECIMAL(16,6) NOT NULL DEFAULT 0,
    "cid_compra_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cid_ingresos_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "cid_ingresos_precio" DECIMAL(16,6) NOT NULL DEFAULT 0,
    "cid_ingresos_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cid_egreso_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "cid_egreso_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "cid_saldo_cantidad" DECIMAL(16,3) NOT NULL DEFAULT 0,
    "cid_saldo_precio" DECIMAL(16,6) NOT NULL DEFAULT 0,
    "cid_saldo_importe" DECIMAL(16,2) NOT NULL DEFAULT 0,
    CONSTRAINT "iin_cierre_detalles_pkey" PRIMARY KEY ("cid_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "iin_partidas_par_codigo_key" ON "iin_partidas"("par_codigo");

-- CreateIndex
CREATE UNIQUE INDEX "iin_productos_prd_codigo_key" ON "iin_productos"("prd_codigo");

-- CreateIndex
CREATE UNIQUE INDEX "iin_unidades_uni_nombre_key" ON "iin_unidades"("uni_nombre");

-- CreateIndex
CREATE UNIQUE INDEX "iin_ingresos_ing_numero_nota_key" ON "iin_ingresos"("ing_numero_nota");

-- CreateIndex
CREATE UNIQUE INDEX "iin_salidas_sal_numero_key" ON "iin_salidas"("sal_numero");

-- CreateIndex
CREATE UNIQUE INDEX "iin_cierres_cie_periodo_key" ON "iin_cierres"("cie_periodo");

-- CreateIndex
CREATE INDEX "iin_productos_nombre_idx" ON "iin_productos"("prd_nombre");

-- CreateIndex
CREATE INDEX "iin_ingresos_fecha_idx" ON "iin_ingresos"("ing_fecha_ingreso");

-- CreateIndex
CREATE INDEX "iin_lotes_producto_stock_idx" ON "iin_lotes"("lot_producto_id", "lot_cantidad_actual");

-- CreateIndex
CREATE INDEX "iin_salidas_fecha_idx" ON "iin_salidas"("sal_fecha");

-- CreateIndex
CREATE INDEX "iin_salida_detalles_lote_idx" ON "iin_salida_detalles"("sdt_lote_id");

-- CreateIndex
CREATE INDEX "iin_cierre_detalles_cierre_idx" ON "iin_cierre_detalles"("cid_cierre_id");

-- AddForeignKey
ALTER TABLE "iin_productos" ADD CONSTRAINT "iin_productos_prd_partida_id_fkey" FOREIGN KEY ("prd_partida_id") REFERENCES "iin_partidas"("par_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iin_ingresos" ADD CONSTRAINT "iin_ingresos_ing_proveedor_id_fkey" FOREIGN KEY ("ing_proveedor_id") REFERENCES "iin_proveedores"("prv_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iin_lotes" ADD CONSTRAINT "iin_lotes_lot_producto_id_fkey" FOREIGN KEY ("lot_producto_id") REFERENCES "iin_productos"("prd_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iin_lotes" ADD CONSTRAINT "iin_lotes_lot_ingreso_id_fkey" FOREIGN KEY ("lot_ingreso_id") REFERENCES "iin_ingresos"("ing_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iin_lotes" ADD CONSTRAINT "iin_lotes_lot_proveedor_id_fkey" FOREIGN KEY ("lot_proveedor_id") REFERENCES "iin_proveedores"("prv_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iin_salidas" ADD CONSTRAINT "iin_salidas_sal_unidad_id_fkey" FOREIGN KEY ("sal_unidad_id") REFERENCES "iin_unidades"("uni_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iin_salida_detalles" ADD CONSTRAINT "iin_salida_detalles_sdt_salida_id_fkey" FOREIGN KEY ("sdt_salida_id") REFERENCES "iin_salidas"("sal_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iin_salida_detalles" ADD CONSTRAINT "iin_salida_detalles_sdt_lote_id_fkey" FOREIGN KEY ("sdt_lote_id") REFERENCES "iin_lotes"("lot_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "iin_cierre_detalles" ADD CONSTRAINT "iin_cierre_detalles_cid_cierre_id_fkey" FOREIGN KEY ("cid_cierre_id") REFERENCES "iin_cierres"("cie_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Defensa en profundidad: la base nunca acepta stock, precio ni cantidades invÃ¡lidas.
ALTER TABLE "iin_lotes" ADD CONSTRAINT "iin_lotes_stock_no_negativo" CHECK ("lot_cantidad_actual" >= 0 AND "lot_cantidad_actual" <= "lot_cantidad_inicial");
ALTER TABLE "iin_lotes" ADD CONSTRAINT "iin_lotes_precio_no_negativo" CHECK ("lot_precio_unitario" >= 0 AND "lot_cantidad_inicial" > 0);
ALTER TABLE "iin_salida_detalles" ADD CONSTRAINT "iin_salida_detalles_cantidad_positiva" CHECK ("sdt_cantidad" > 0);
ALTER TABLE "iin_salidas" ADD CONSTRAINT "iin_salidas_estado_valido" CHECK ("sal_estado" IN ('ACTIVA', 'ANULADA'));

-- Un proveedor no puede repetirse aunque cambien mayÃºsculas/minÃºsculas ni espacios sobrantes.
CREATE UNIQUE INDEX "iin_proveedores_nombre_lower_key" ON "iin_proveedores"(lower(btrim("prv_nombre")));
