-- Liquidación documental de compras externas de pacientes.
-- Se mantiene separada de ingresos/lotes/salidas físicas para no alterar stock.
CREATE TABLE "iin_reembolsos" (
    "rmb_id" SERIAL NOT NULL,
    "rmb_numero" TEXT NOT NULL,
    "rmb_almacen_id" INTEGER NOT NULL,
    "rmb_fecha" DATE NOT NULL,
    "rmb_responsable" TEXT NOT NULL,
    "rmb_observacion" TEXT,
    "rmb_usuario_id" INTEGER NOT NULL,
    "rmb_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "iin_reembolsos_pkey" PRIMARY KEY ("rmb_id")
);

CREATE TABLE "iin_reembolso_detalles" (
    "rbd_id" SERIAL NOT NULL,
    "rbd_reembolso_id" INTEGER NOT NULL,
    "rbd_producto_id" INTEGER NOT NULL,
    "rbd_referencia" TEXT NOT NULL,
    "rbd_cantidad" INTEGER NOT NULL,
    "rbd_precio_unitario" DECIMAL(14,2) NOT NULL,
    "rbd_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "iin_reembolso_detalles_pkey" PRIMARY KEY ("rbd_id"),
    CONSTRAINT "iin_reembolso_detalles_cantidad_check" CHECK ("rbd_cantidad" > 0),
    CONSTRAINT "iin_reembolso_detalles_precio_check" CHECK ("rbd_precio_unitario" >= 0)
);

CREATE UNIQUE INDEX "iin_reembolsos_numero_key" ON "iin_reembolsos"("rmb_numero");
CREATE INDEX "iin_reembolsos_almacen_fecha_idx" ON "iin_reembolsos"("rmb_almacen_id", "rmb_fecha");
CREATE INDEX "iin_reembolso_detalles_reembolso_idx" ON "iin_reembolso_detalles"("rbd_reembolso_id");
CREATE INDEX "iin_reembolso_detalles_producto_idx" ON "iin_reembolso_detalles"("rbd_producto_id");

ALTER TABLE "iin_reembolsos" ADD CONSTRAINT "iin_reembolsos_almacen_id_fkey"
    FOREIGN KEY ("rmb_almacen_id") REFERENCES "iin_almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "iin_reembolso_detalles" ADD CONSTRAINT "iin_reembolso_detalles_reembolso_id_fkey"
    FOREIGN KEY ("rbd_reembolso_id") REFERENCES "iin_reembolsos"("rmb_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "iin_reembolso_detalles" ADD CONSTRAINT "iin_reembolso_detalles_producto_id_fkey"
    FOREIGN KEY ("rbd_producto_id") REFERENCES "iin_productos"("prd_id") ON DELETE RESTRICT ON UPDATE CASCADE;
