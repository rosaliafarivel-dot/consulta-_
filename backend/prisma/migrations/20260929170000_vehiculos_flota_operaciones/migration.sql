-- Gestión de vehículos: flota, conductores, asignaciones y salidas/entradas.
-- Integrado desde el módulo PHP/MySQL "modulovehiculos" (M2 Flota + M3 Operaciones).

-- CreateTable
CREATE TABLE "vehiculos" (
    "veh_id" SERIAL NOT NULL,
    "veh_placa" TEXT NOT NULL,
    "veh_marca" TEXT NOT NULL,
    "veh_modelo" TEXT NOT NULL,
    "veh_anio" INTEGER NOT NULL,
    "veh_color" TEXT,
    "veh_tipo" TEXT NOT NULL DEFAULT 'automovil',
    "veh_numero_motor" TEXT,
    "veh_numero_chasis" TEXT,
    "veh_capacidad_pasajeros" INTEGER,
    "veh_kilometraje" INTEGER NOT NULL DEFAULT 0,
    "veh_estado" TEXT NOT NULL DEFAULT 'disponible',
    "veh_fecha_adquisicion" DATE,
    "veh_establecimiento_id" INTEGER,
    "veh_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "veh_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehiculos_pkey" PRIMARY KEY ("veh_id")
);

-- CreateTable
CREATE TABLE "conductores" (
    "cnd_id" SERIAL NOT NULL,
    "cnd_nombre_completo" TEXT NOT NULL,
    "cnd_ci" TEXT NOT NULL,
    "cnd_numero_licencia" TEXT NOT NULL,
    "cnd_categoria_licencia" TEXT NOT NULL,
    "cnd_fecha_vencimiento_licencia" DATE NOT NULL,
    "cnd_telefono" TEXT,
    "cnd_correo" TEXT,
    "cnd_estado" TEXT NOT NULL DEFAULT 'activo',
    "cnd_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cnd_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conductores_pkey" PRIMARY KEY ("cnd_id")
);

-- CreateTable
CREATE TABLE "asignaciones_vehiculo" (
    "asv_id" SERIAL NOT NULL,
    "asv_vehiculo_id" INTEGER NOT NULL,
    "asv_conductor_id" INTEGER NOT NULL,
    "asv_fecha_inicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "asv_fecha_fin" TIMESTAMP(3),
    "asv_estado" TEXT NOT NULL DEFAULT 'activa',
    "asv_observaciones_inicio" VARCHAR(500),
    "asv_observaciones_cierre" VARCHAR(500),
    "asv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "asv_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "asignaciones_vehiculo_pkey" PRIMARY KEY ("asv_id")
);

-- CreateTable
CREATE TABLE "salidas_vehiculo" (
    "slv_id" SERIAL NOT NULL,
    "slv_asignacion_id" INTEGER NOT NULL,
    "slv_fecha_hora_salida" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "slv_kilometraje_salida" INTEGER NOT NULL,
    "slv_destino" TEXT NOT NULL,
    "slv_motivo" TEXT NOT NULL,
    "slv_unidad_solicitante" TEXT,
    "slv_nombre_autoriza" TEXT,
    "slv_vale_combustible" TEXT,
    "slv_litros_combustible" DECIMAL(8,2),
    "slv_observaciones" VARCHAR(500),
    "slv_estado" TEXT NOT NULL DEFAULT 'en_curso',
    "slv_usuario_registro_id" INTEGER NOT NULL,
    "slv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "salidas_vehiculo_pkey" PRIMARY KEY ("slv_id")
);

-- CreateTable
CREATE TABLE "entradas_vehiculo" (
    "etv_id" SERIAL NOT NULL,
    "etv_salida_id" INTEGER NOT NULL,
    "etv_fecha_hora_entrada" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "etv_kilometraje_entrada" INTEGER NOT NULL,
    "etv_observaciones" VARCHAR(500),
    "etv_usuario_registro_id" INTEGER NOT NULL,
    "etv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "entradas_vehiculo_pkey" PRIMARY KEY ("etv_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vehiculos_veh_placa_key" ON "vehiculos"("veh_placa");

-- CreateIndex
CREATE UNIQUE INDEX "conductores_cnd_ci_key" ON "conductores"("cnd_ci");

-- CreateIndex
CREATE UNIQUE INDEX "conductores_cnd_numero_licencia_key" ON "conductores"("cnd_numero_licencia");

-- CreateIndex
CREATE INDEX "asignaciones_vehiculo_asv_vehiculo_id_asv_estado_idx" ON "asignaciones_vehiculo"("asv_vehiculo_id", "asv_estado");

-- CreateIndex
CREATE INDEX "asignaciones_vehiculo_asv_conductor_id_asv_estado_idx" ON "asignaciones_vehiculo"("asv_conductor_id", "asv_estado");

-- CreateIndex
CREATE INDEX "salidas_vehiculo_slv_asignacion_id_slv_estado_idx" ON "salidas_vehiculo"("slv_asignacion_id", "slv_estado");

-- CreateIndex
CREATE UNIQUE INDEX "entradas_vehiculo_etv_salida_id_key" ON "entradas_vehiculo"("etv_salida_id");

-- AddForeignKey
ALTER TABLE "vehiculos" ADD CONSTRAINT "vehiculos_veh_establecimiento_id_fkey" FOREIGN KEY ("veh_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asignaciones_vehiculo" ADD CONSTRAINT "asignaciones_vehiculo_asv_vehiculo_id_fkey" FOREIGN KEY ("asv_vehiculo_id") REFERENCES "vehiculos"("veh_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asignaciones_vehiculo" ADD CONSTRAINT "asignaciones_vehiculo_asv_conductor_id_fkey" FOREIGN KEY ("asv_conductor_id") REFERENCES "conductores"("cnd_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "salidas_vehiculo" ADD CONSTRAINT "salidas_vehiculo_slv_asignacion_id_fkey" FOREIGN KEY ("slv_asignacion_id") REFERENCES "asignaciones_vehiculo"("asv_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entradas_vehiculo" ADD CONSTRAINT "entradas_vehiculo_etv_salida_id_fkey" FOREIGN KEY ("etv_salida_id") REFERENCES "salidas_vehiculo"("slv_id") ON DELETE CASCADE ON UPDATE CASCADE;
