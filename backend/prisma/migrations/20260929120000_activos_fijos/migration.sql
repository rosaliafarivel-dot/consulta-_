-- CreateTable
CREATE TABLE "activos_categorias" (
    "acg_id" SERIAL NOT NULL,
    "acg_nombre" TEXT NOT NULL,

    CONSTRAINT "activos_categorias_pkey" PRIMARY KEY ("acg_id")
);

-- CreateTable
CREATE TABLE "activos_zonas" (
    "azn_id" SERIAL NOT NULL,
    "azn_nombre" TEXT NOT NULL,

    CONSTRAINT "activos_zonas_pkey" PRIMARY KEY ("azn_id")
);

-- CreateTable
CREATE TABLE "activos_areas" (
    "aar_id" SERIAL NOT NULL,
    "aar_nombre" TEXT NOT NULL,
    "aar_ubicacion" TEXT,
    "aar_observaciones" TEXT,

    CONSTRAINT "activos_areas_pkey" PRIMARY KEY ("aar_id")
);

-- CreateTable
CREATE TABLE "activos_custodios" (
    "cus_id" SERIAL NOT NULL,
    "cus_area_id" INTEGER,
    "cus_nombre" TEXT NOT NULL,
    "cus_apellido" TEXT NOT NULL DEFAULT '',
    "cus_ci" TEXT,
    "cus_cargo" TEXT NOT NULL,
    "cus_modalidad" TEXT,
    "cus_fecha_nacimiento" DATE,
    "cus_fecha_registro" DATE,
    "cus_observaciones" TEXT,
    "cus_activo" BOOLEAN NOT NULL DEFAULT true,
    "cus_usuario_id" INTEGER,

    CONSTRAINT "activos_custodios_pkey" PRIMARY KEY ("cus_id")
);

-- CreateTable
CREATE TABLE "activos_fijos" (
    "act_id" SERIAL NOT NULL,
    "act_codigo" TEXT NOT NULL,
    "act_nombre" TEXT NOT NULL,
    "act_marca" TEXT,
    "act_modelo" TEXT,
    "act_serie" TEXT,
    "act_calidad" TEXT NOT NULL DEFAULT 'REGULAR',
    "act_descripcion" TEXT,
    "act_categoria_id" INTEGER,
    "act_zona_id" INTEGER,
    "act_estado" TEXT NOT NULL DEFAULT 'NUEVA_ADQUISICION',
    "act_fecha_alta" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "act_fecha_transferencia" TIMESTAMP(3),
    "act_fecha_baja" TIMESTAMP(3),
    "act_motivo_baja" TEXT,

    CONSTRAINT "activos_fijos_pkey" PRIMARY KEY ("act_id")
);

-- CreateTable
CREATE TABLE "activos_asignaciones" (
    "asg_id" SERIAL NOT NULL,
    "asg_activo_id" INTEGER NOT NULL,
    "asg_custodio_id" INTEGER NOT NULL,
    "asg_custodio_anterior" TEXT,
    "asg_tipo" TEXT,
    "asg_observaciones" TEXT,
    "asg_fecha_asignacion" TIMESTAMP(3) NOT NULL,
    "asg_fecha_devolucion" TIMESTAMP(3),
    "asg_usuario_id" INTEGER,

    CONSTRAINT "activos_asignaciones_pkey" PRIMARY KEY ("asg_id")
);

-- CreateTable
CREATE TABLE "activos_salidas" (
    "sld_id" SERIAL NOT NULL,
    "sld_activo_id" INTEGER NOT NULL,
    "sld_motivo" TEXT NOT NULL,
    "sld_destino" TEXT,
    "sld_fecha_salida" TIMESTAMP(3) NOT NULL,
    "sld_fecha_retorno_estimada" DATE,
    "sld_fecha_retorno_real" TIMESTAMP(3),
    "sld_estado_anterior" TEXT,
    "sld_observaciones" TEXT,
    "sld_registrado_por" TEXT,
    "sld_usuario_id" INTEGER,

    CONSTRAINT "activos_salidas_pkey" PRIMARY KEY ("sld_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "activos_categorias_acg_nombre_key" ON "activos_categorias"("acg_nombre");

-- CreateIndex
CREATE UNIQUE INDEX "activos_zonas_azn_nombre_key" ON "activos_zonas"("azn_nombre");

-- CreateIndex
CREATE UNIQUE INDEX "activos_areas_aar_nombre_key" ON "activos_areas"("aar_nombre");

-- CreateIndex
CREATE UNIQUE INDEX "activos_custodios_cus_usuario_id_key" ON "activos_custodios"("cus_usuario_id");

-- CreateIndex
CREATE INDEX "activos_custodios_cus_area_id_idx" ON "activos_custodios"("cus_area_id");

-- CreateIndex
CREATE UNIQUE INDEX "activos_fijos_act_codigo_key" ON "activos_fijos"("act_codigo");

-- CreateIndex
CREATE INDEX "activos_fijos_act_estado_idx" ON "activos_fijos"("act_estado");

-- CreateIndex
CREATE INDEX "activos_fijos_act_categoria_id_idx" ON "activos_fijos"("act_categoria_id");

-- CreateIndex
CREATE INDEX "activos_fijos_act_zona_id_idx" ON "activos_fijos"("act_zona_id");

-- CreateIndex
CREATE INDEX "activos_asignaciones_asg_activo_id_asg_fecha_devolucion_idx" ON "activos_asignaciones"("asg_activo_id", "asg_fecha_devolucion");

-- CreateIndex
CREATE INDEX "activos_asignaciones_asg_custodio_id_idx" ON "activos_asignaciones"("asg_custodio_id");

-- CreateIndex
CREATE INDEX "activos_salidas_sld_activo_id_idx" ON "activos_salidas"("sld_activo_id");

-- CreateIndex
CREATE INDEX "activos_salidas_sld_fecha_retorno_real_idx" ON "activos_salidas"("sld_fecha_retorno_real");

-- AddForeignKey
ALTER TABLE "activos_custodios" ADD CONSTRAINT "activos_custodios_cus_area_id_fkey" FOREIGN KEY ("cus_area_id") REFERENCES "activos_areas"("aar_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activos_fijos" ADD CONSTRAINT "activos_fijos_act_categoria_id_fkey" FOREIGN KEY ("act_categoria_id") REFERENCES "activos_categorias"("acg_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activos_fijos" ADD CONSTRAINT "activos_fijos_act_zona_id_fkey" FOREIGN KEY ("act_zona_id") REFERENCES "activos_zonas"("azn_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activos_asignaciones" ADD CONSTRAINT "activos_asignaciones_asg_activo_id_fkey" FOREIGN KEY ("asg_activo_id") REFERENCES "activos_fijos"("act_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activos_asignaciones" ADD CONSTRAINT "activos_asignaciones_asg_custodio_id_fkey" FOREIGN KEY ("asg_custodio_id") REFERENCES "activos_custodios"("cus_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activos_salidas" ADD CONSTRAINT "activos_salidas_sld_activo_id_fkey" FOREIGN KEY ("sld_activo_id") REFERENCES "activos_fijos"("act_id") ON DELETE RESTRICT ON UPDATE CASCADE;
