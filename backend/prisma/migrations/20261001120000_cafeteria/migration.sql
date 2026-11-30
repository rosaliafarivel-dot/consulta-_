-- Módulo Cafetería: catálogo, inventario, clientes, caja, promociones y ventas.
-- Integrado desde el módulo PHP/MySQL «ventas-master». Escrita a mano siguiendo el
-- formato de Prisma: tras pegar cafeteria.prisma en schema.prisma, correr
-- `npx prisma migrate dev` y verificar que no propone cambios adicionales.

-- CreateTable
CREATE TABLE "caf_categorias" (
    "ctg_id" SERIAL NOT NULL,
    "ctg_usuario_id" INTEGER NOT NULL,
    "ctg_nombre" TEXT NOT NULL,
    "ctg_activo" BOOLEAN NOT NULL DEFAULT true,
    "ctg_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "caf_categorias_pkey" PRIMARY KEY ("ctg_id")
);

-- CreateTable
CREATE TABLE "caf_articulos" (
    "art_id" SERIAL NOT NULL,
    "art_categoria_id" INTEGER NOT NULL,
    "art_usuario_id" INTEGER NOT NULL,
    "art_nombre" TEXT NOT NULL,
    "art_descripcion" TEXT,
    "art_imagen" TEXT,
    "art_precio" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "art_stock" INTEGER NOT NULL DEFAULT 0,
    "art_stock_minimo" INTEGER NOT NULL DEFAULT 5,
    "art_activo" BOOLEAN NOT NULL DEFAULT true,
    "art_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "art_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "caf_articulos_pkey" PRIMARY KEY ("art_id"),
    -- Defensa en profundidad: la base nunca acepta stock ni precio negativos.
    CONSTRAINT "caf_articulos_stock_no_negativo" CHECK ("art_stock" >= 0),
    CONSTRAINT "caf_articulos_precio_no_negativo" CHECK ("art_precio" >= 0)
);

-- CreateTable
CREATE TABLE "caf_clientes" (
    "cli_id" SERIAL NOT NULL,
    "cli_usuario_id" INTEGER NOT NULL,
    "cli_nombre" TEXT NOT NULL,
    "cli_apellido" TEXT,
    "cli_telefono" TEXT,
    "cli_email" TEXT,
    "cli_puntos" INTEGER NOT NULL DEFAULT 0,
    "cli_registrado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "caf_clientes_pkey" PRIMARY KEY ("cli_id")
);

-- CreateTable
CREATE TABLE "caf_cajas" (
    "cja_id" SERIAL NOT NULL,
    "cja_usuario_id" INTEGER NOT NULL,
    "cja_monto_apertura" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "cja_monto_cierre_sistema" DECIMAL(10,2),
    "cja_monto_cierre_real" DECIMAL(10,2),
    "cja_diferencia" DECIMAL(10,2),
    "cja_abierta_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cja_cerrada_en" TIMESTAMP(3),
    "cja_estado" TEXT NOT NULL DEFAULT 'abierta',
    "cja_observaciones" TEXT,

    CONSTRAINT "caf_cajas_pkey" PRIMARY KEY ("cja_id")
);

-- CreateTable
CREATE TABLE "caf_promociones" (
    "prm_id" SERIAL NOT NULL,
    "prm_usuario_id" INTEGER NOT NULL,
    "prm_nombre" TEXT NOT NULL,
    "prm_tipo" TEXT NOT NULL DEFAULT 'porcentaje',
    "prm_valor" DECIMAL(10,2) NOT NULL,
    "prm_articulo_id" INTEGER,
    "prm_monto_minimo_compra" DECIMAL(10,2),
    "prm_solo_clientes_frecuentes" BOOLEAN NOT NULL DEFAULT false,
    "prm_fecha_inicio" DATE NOT NULL,
    "prm_fecha_fin" DATE NOT NULL,
    "prm_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "caf_promociones_pkey" PRIMARY KEY ("prm_id"),
    CONSTRAINT "caf_promociones_fechas_validas" CHECK ("prm_fecha_fin" >= "prm_fecha_inicio")
);

-- CreateTable
CREATE TABLE "caf_ventas" (
    "vnt_id" SERIAL NOT NULL,
    "vnt_cliente_id" INTEGER,
    "vnt_usuario_id" INTEGER NOT NULL,
    "vnt_caja_id" INTEGER,
    "vnt_promocion_id" INTEGER,
    "vnt_tipo_entrega" TEXT NOT NULL DEFAULT 'para_llevar',
    "vnt_numero_mesa" TEXT,
    "vnt_subtotal" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "vnt_descuento" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "vnt_total" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "vnt_metodo_pago" TEXT NOT NULL DEFAULT 'efectivo',
    "vnt_estado" TEXT NOT NULL DEFAULT 'pendiente',
    "vnt_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "caf_ventas_pkey" PRIMARY KEY ("vnt_id")
);

-- CreateTable
CREATE TABLE "caf_detalle_ventas" (
    "dtv_id" SERIAL NOT NULL,
    "dtv_venta_id" INTEGER NOT NULL,
    "dtv_articulo_id" INTEGER NOT NULL,
    "dtv_cantidad" INTEGER NOT NULL,
    "dtv_precio_unitario" DECIMAL(10,2) NOT NULL,
    "dtv_subtotal" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "caf_detalle_ventas_pkey" PRIMARY KEY ("dtv_id"),
    CONSTRAINT "caf_detalle_ventas_cantidad_positiva" CHECK ("dtv_cantidad" > 0)
);

-- CreateTable
CREATE TABLE "caf_movimientos_inventario" (
    "mvi_id" SERIAL NOT NULL,
    "mvi_articulo_id" INTEGER NOT NULL,
    "mvi_usuario_id" INTEGER NOT NULL,
    "mvi_tipo" TEXT NOT NULL,
    "mvi_cantidad" INTEGER NOT NULL,
    "mvi_motivo" TEXT,
    "mvi_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "caf_movimientos_inventario_pkey" PRIMARY KEY ("mvi_id")
);

-- CreateTable
CREATE TABLE "caf_notificaciones" (
    "ntc_id" SERIAL NOT NULL,
    "ntc_rol_destino" TEXT NOT NULL,
    "ntc_tipo" TEXT NOT NULL,
    "ntc_mensaje" TEXT NOT NULL,
    "ntc_leida" BOOLEAN NOT NULL DEFAULT false,
    "ntc_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "caf_notificaciones_pkey" PRIMARY KEY ("ntc_id")
);

-- CreateIndex
CREATE INDEX "caf_articulos_categoria_idx" ON "caf_articulos"("art_categoria_id");

-- CreateIndex
CREATE INDEX "caf_cajas_usuario_estado_idx" ON "caf_cajas"("cja_usuario_id", "cja_estado");

-- CreateIndex
CREATE INDEX "caf_ventas_estado_fecha_idx" ON "caf_ventas"("vnt_estado", "vnt_fecha");

-- CreateIndex
CREATE INDEX "caf_ventas_caja_idx" ON "caf_ventas"("vnt_caja_id");

-- CreateIndex
CREATE INDEX "caf_detalle_ventas_venta_idx" ON "caf_detalle_ventas"("dtv_venta_id");

-- CreateIndex
CREATE INDEX "caf_movimientos_articulo_fecha_idx" ON "caf_movimientos_inventario"("mvi_articulo_id", "mvi_fecha");

-- CreateIndex
CREATE INDEX "caf_notificaciones_rol_leida_idx" ON "caf_notificaciones"("ntc_rol_destino", "ntc_leida");

-- Índice único PARCIAL: un usuario no puede tener dos turnos de caja abiertos a la
-- vez. En el PHP solo se validaba en código (carrera entre dos clics). Prisma no
-- expresa índices parciales: si `migrate dev` propusiera borrarlo, conservarlo.
CREATE UNIQUE INDEX "caf_cajas_un_turno_abierto_uq" ON "caf_cajas"("cja_usuario_id") WHERE "cja_estado" = 'abierta';

-- AddForeignKey
ALTER TABLE "caf_articulos" ADD CONSTRAINT "caf_articulos_art_categoria_id_fkey" FOREIGN KEY ("art_categoria_id") REFERENCES "caf_categorias"("ctg_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caf_promociones" ADD CONSTRAINT "caf_promociones_prm_articulo_id_fkey" FOREIGN KEY ("prm_articulo_id") REFERENCES "caf_articulos"("art_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caf_ventas" ADD CONSTRAINT "caf_ventas_vnt_cliente_id_fkey" FOREIGN KEY ("vnt_cliente_id") REFERENCES "caf_clientes"("cli_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caf_ventas" ADD CONSTRAINT "caf_ventas_vnt_caja_id_fkey" FOREIGN KEY ("vnt_caja_id") REFERENCES "caf_cajas"("cja_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caf_ventas" ADD CONSTRAINT "caf_ventas_vnt_promocion_id_fkey" FOREIGN KEY ("vnt_promocion_id") REFERENCES "caf_promociones"("prm_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caf_detalle_ventas" ADD CONSTRAINT "caf_detalle_ventas_dtv_venta_id_fkey" FOREIGN KEY ("dtv_venta_id") REFERENCES "caf_ventas"("vnt_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caf_detalle_ventas" ADD CONSTRAINT "caf_detalle_ventas_dtv_articulo_id_fkey" FOREIGN KEY ("dtv_articulo_id") REFERENCES "caf_articulos"("art_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caf_movimientos_inventario" ADD CONSTRAINT "caf_movimientos_inventario_mvi_articulo_id_fkey" FOREIGN KEY ("mvi_articulo_id") REFERENCES "caf_articulos"("art_id") ON DELETE RESTRICT ON UPDATE CASCADE;
