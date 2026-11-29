-- CreateTable
CREATE TABLE "farmadoc_departamentos" (
    "fdd_id" SERIAL NOT NULL,
    "fdd_nombre" TEXT NOT NULL,
    "fdd_descripcion" TEXT,
    "fdd_activo" BOOLEAN NOT NULL DEFAULT true,
    "fdd_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "farmadoc_departamentos_pkey" PRIMARY KEY ("fdd_id")
);

-- CreateTable
CREATE TABLE "farmadoc_sucursales" (
    "fds_id" SERIAL NOT NULL,
    "fds_nombre" TEXT NOT NULL,
    "fds_direccion" TEXT,
    "fds_departamento_id" INTEGER NOT NULL,
    "fds_activo" BOOLEAN NOT NULL DEFAULT true,
    "fds_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "farmadoc_sucursales_pkey" PRIMARY KEY ("fds_id")
);

-- CreateTable
CREATE TABLE "farmadoc_categorias" (
    "fdc_id" SERIAL NOT NULL,
    "fdc_nombre" TEXT NOT NULL,
    "fdc_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "farmadoc_categorias_pkey" PRIMARY KEY ("fdc_id")
);

-- CreateTable
CREATE TABLE "farmadoc_insumos" (
    "fdi_id" SERIAL NOT NULL,
    "fdi_nombre" TEXT NOT NULL,
    "fdi_categoria_id" INTEGER NOT NULL,
    "fdi_unidad_medida" TEXT NOT NULL,
    "fdi_stock_minimo" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "fdi_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "farmadoc_insumos_pkey" PRIMARY KEY ("fdi_id")
);

-- CreateTable
CREATE TABLE "farmadoc_movimientos" (
    "fdm_id" SERIAL NOT NULL,
    "fdm_sucursal_id" INTEGER NOT NULL,
    "fdm_creado_por_id" INTEGER NOT NULL,
    "fdm_mes" INTEGER NOT NULL,
    "fdm_anio" INTEGER NOT NULL,
    "fdm_estado" TEXT NOT NULL DEFAULT 'borrador',
    "fdm_fecha_envio" TIMESTAMP(3),
    "fdm_comentario_rechazo" TEXT,
    "fdm_validado_por_id" INTEGER,
    "fdm_validado_en" TIMESTAMP(3),
    "fdm_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "farmadoc_movimientos_pkey" PRIMARY KEY ("fdm_id")
);

-- CreateTable
CREATE TABLE "farmadoc_movimiento_lineas" (
    "fdl_id" SERIAL NOT NULL,
    "fdl_movimiento_id" INTEGER NOT NULL,
    "fdl_insumo_id" INTEGER NOT NULL,
    "fdl_saldo_anterior" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "fdl_ingresos" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "fdl_egresos" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "fdl_saldo_actual" DECIMAL(12,2) NOT NULL DEFAULT 0,

    CONSTRAINT "farmadoc_movimiento_lineas_pkey" PRIMARY KEY ("fdl_id")
);

-- CreateTable
CREATE TABLE "farmadoc_permisos" (
    "fdp_rol_id" INTEGER NOT NULL,
    "fdp_modulo" TEXT NOT NULL,
    "fdp_ver" BOOLEAN NOT NULL DEFAULT false,
    "fdp_crear" BOOLEAN NOT NULL DEFAULT false,
    "fdp_editar" BOOLEAN NOT NULL DEFAULT false,
    "fdp_eliminar" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "farmadoc_permisos_pkey" PRIMARY KEY ("fdp_rol_id","fdp_modulo")
);

-- CreateTable
CREATE TABLE "farmadoc_perfiles" (
    "fdu_usuario_id" INTEGER NOT NULL,
    "fdu_sucursal_id" INTEGER,
    "fdu_legado_id" INTEGER,
    "fdu_cargo_legado_id" INTEGER,
    "fdu_foto_perfil" TEXT,
    "fdu_debe_cambiar_password" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "farmadoc_perfiles_pkey" PRIMARY KEY ("fdu_usuario_id")
);

-- CreateTable
CREATE TABLE "farmadoc_notificaciones" (
    "fdn_id" SERIAL NOT NULL,
    "fdn_usuario_id" INTEGER NOT NULL,
    "fdn_tipo" TEXT,
    "fdn_periodo_mes" INTEGER,
    "fdn_periodo_anio" INTEGER,
    "fdn_mensaje" TEXT NOT NULL,
    "fdn_url_destino" TEXT,
    "fdn_leida" BOOLEAN NOT NULL DEFAULT false,
    "fdn_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "farmadoc_notificaciones_pkey" PRIMARY KEY ("fdn_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "farmadoc_departamentos_fdd_nombre_key" ON "farmadoc_departamentos"("fdd_nombre");

-- CreateIndex
CREATE UNIQUE INDEX "farmadoc_sucursales_fds_nombre_fds_departamento_id_key" ON "farmadoc_sucursales"("fds_nombre", "fds_departamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "farmadoc_categorias_fdc_nombre_key" ON "farmadoc_categorias"("fdc_nombre");

-- CreateIndex
CREATE UNIQUE INDEX "farmadoc_insumos_fdi_nombre_fdi_categoria_id_key" ON "farmadoc_insumos"("fdi_nombre", "fdi_categoria_id");

-- CreateIndex
CREATE INDEX "farmadoc_movimientos_fdm_anio_fdm_mes_idx" ON "farmadoc_movimientos"("fdm_anio", "fdm_mes");

-- CreateIndex
CREATE INDEX "farmadoc_movimientos_fdm_estado_idx" ON "farmadoc_movimientos"("fdm_estado");

-- CreateIndex
CREATE UNIQUE INDEX "farmadoc_movimientos_fdm_sucursal_id_fdm_mes_fdm_anio_key" ON "farmadoc_movimientos"("fdm_sucursal_id", "fdm_mes", "fdm_anio");

-- CreateIndex
CREATE UNIQUE INDEX "farmadoc_lineas_mov_insumo_key" ON "farmadoc_movimiento_lineas"("fdl_movimiento_id", "fdl_insumo_id");

-- CreateIndex
CREATE UNIQUE INDEX "farmadoc_perfiles_fdu_legado_id_key" ON "farmadoc_perfiles"("fdu_legado_id");

-- CreateIndex
CREATE INDEX "farmadoc_notificaciones_fdn_usuario_id_fdn_leida_idx" ON "farmadoc_notificaciones"("fdn_usuario_id", "fdn_leida");

-- CreateIndex
CREATE UNIQUE INDEX "farmadoc_notif_dedupe_key" ON "farmadoc_notificaciones"("fdn_usuario_id", "fdn_tipo", "fdn_periodo_mes", "fdn_periodo_anio");

-- AddForeignKey
ALTER TABLE "farmadoc_sucursales" ADD CONSTRAINT "farmadoc_sucursales_fds_departamento_id_fkey" FOREIGN KEY ("fds_departamento_id") REFERENCES "farmadoc_departamentos"("fdd_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmadoc_insumos" ADD CONSTRAINT "farmadoc_insumos_fdi_categoria_id_fkey" FOREIGN KEY ("fdi_categoria_id") REFERENCES "farmadoc_categorias"("fdc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmadoc_movimientos" ADD CONSTRAINT "farmadoc_movimientos_fdm_sucursal_id_fkey" FOREIGN KEY ("fdm_sucursal_id") REFERENCES "farmadoc_sucursales"("fds_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmadoc_movimientos" ADD CONSTRAINT "farmadoc_movimientos_fdm_creado_por_id_fkey" FOREIGN KEY ("fdm_creado_por_id") REFERENCES "usuarios"("srs_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmadoc_movimientos" ADD CONSTRAINT "farmadoc_movimientos_fdm_validado_por_id_fkey" FOREIGN KEY ("fdm_validado_por_id") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmadoc_movimiento_lineas" ADD CONSTRAINT "farmadoc_movimiento_lineas_fdl_movimiento_id_fkey" FOREIGN KEY ("fdl_movimiento_id") REFERENCES "farmadoc_movimientos"("fdm_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmadoc_movimiento_lineas" ADD CONSTRAINT "farmadoc_movimiento_lineas_fdl_insumo_id_fkey" FOREIGN KEY ("fdl_insumo_id") REFERENCES "farmadoc_insumos"("fdi_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmadoc_permisos" ADD CONSTRAINT "farmadoc_permisos_fdp_rol_id_fkey" FOREIGN KEY ("fdp_rol_id") REFERENCES "roles"("rls_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmadoc_perfiles" ADD CONSTRAINT "farmadoc_perfiles_fdu_usuario_id_fkey" FOREIGN KEY ("fdu_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmadoc_perfiles" ADD CONSTRAINT "farmadoc_perfiles_fdu_sucursal_id_fkey" FOREIGN KEY ("fdu_sucursal_id") REFERENCES "farmadoc_sucursales"("fds_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farmadoc_notificaciones" ADD CONSTRAINT "farmadoc_notificaciones_fdn_usuario_id_fkey" FOREIGN KEY ("fdn_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE CASCADE ON UPDATE CASCADE;
