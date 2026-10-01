-- CreateTable
CREATE TABLE "planillas_cotizacion" (
    "plc_id" SERIAL NOT NULL,
    "plc_empresa_id" INTEGER NOT NULL,
    "plc_periodo_gestion" INTEGER NOT NULL,
    "plc_periodo_mes" INTEGER NOT NULL,
    "plc_fecha_registro" DATE NOT NULL,
    "plc_numero_empleados" INTEGER NOT NULL,
    "plc_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "planillas_cotizacion_pkey" PRIMARY KEY ("plc_id")
);

-- CreateTable
CREATE TABLE "detalles_planilla_cotizacion" (
    "dpc_id" SERIAL NOT NULL,
    "dpc_planilla_id" INTEGER NOT NULL,
    "dpc_tipo_asegurado" TEXT NOT NULL,
    "dpc_cantidad_titulares" INTEGER NOT NULL DEFAULT 0,
    "dpc_cantidad_beneficiarios" INTEGER NOT NULL DEFAULT 0,
    "dpc_monto_titulares" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dpc_monto_beneficiarios" DECIMAL(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT "detalles_planilla_cotizacion_pkey" PRIMARY KEY ("dpc_id")
);

-- CreateIndex
CREATE INDEX "planillas_cotizacion_plc_empresa_id_idx" ON "planillas_cotizacion"("plc_empresa_id");

-- CreateIndex
CREATE UNIQUE INDEX "planillas_cotizacion_plc_empresa_id_plc_periodo_gestion_plc_key" ON "planillas_cotizacion"("plc_empresa_id", "plc_periodo_gestion", "plc_periodo_mes");

-- CreateIndex
CREATE UNIQUE INDEX "detalles_planilla_cotizacion_dpc_planilla_id_dpc_tipo_asegu_key" ON "detalles_planilla_cotizacion"("dpc_planilla_id", "dpc_tipo_asegurado");

-- AddForeignKey
ALTER TABLE "planillas_cotizacion" ADD CONSTRAINT "planillas_cotizacion_plc_empresa_id_fkey" FOREIGN KEY ("plc_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_planilla_cotizacion" ADD CONSTRAINT "detalles_planilla_cotizacion_dpc_planilla_id_fkey" FOREIGN KEY ("dpc_planilla_id") REFERENCES "planillas_cotizacion"("plc_id") ON DELETE CASCADE ON UPDATE CASCADE;
