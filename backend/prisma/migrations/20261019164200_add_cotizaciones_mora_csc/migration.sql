-- CreateTable
CREATE TABLE "planillas_salarios" (
    "pls_id" SERIAL NOT NULL,
    "pls_empresa_id" INTEGER NOT NULL,
    "pls_periodo_gestion" INTEGER NOT NULL,
    "pls_periodo_mes" INTEGER NOT NULL,
    "pls_fecha_presentacion" DATE NOT NULL,
    "pls_numero_empleados" INTEGER NOT NULL,
    "pls_tipo_planilla" TEXT NOT NULL,
    "pls_estado" TEXT NOT NULL DEFAULT 'BORRADOR',
    "pls_total_aporte" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "pls_observaciones" TEXT,
    "pls_usuario_registro_id" INTEGER,
    "pls_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pls_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "planillas_salarios_pkey" PRIMARY KEY ("pls_id")
);

-- CreateTable
CREATE TABLE "detalles_aporte" (
    "dap_id" SERIAL NOT NULL,
    "dap_planilla_id" INTEGER NOT NULL,
    "dap_ci_trabajador" TEXT,
    "dap_nombre_trabajador" TEXT,
    "dap_total_ganado" DECIMAL(14,2) NOT NULL,
    "dap_haber_basico" DECIMAL(14,2) NOT NULL,
    "dap_smn_vigente" DECIMAL(14,2) NOT NULL DEFAULT 3300.00,
    "dap_es_planilla_diferencia" BOOLEAN NOT NULL DEFAULT false,
    "dap_base_calculo" DECIMAL(14,2) NOT NULL,
    "dap_porcentaje_aporte" DECIMAL(5,2) NOT NULL,
    "dap_monto_aporte" DECIMAL(14,2) NOT NULL,
    "dap_cargo" TEXT,
    "dap_observacion" TEXT,

    CONSTRAINT "detalles_aporte_pkey" PRIMARY KEY ("dap_id")
);

-- CreateTable
CREATE TABLE "matriz_control_aportes" (
    "mca_id" SERIAL NOT NULL,
    "mca_empresa_id" INTEGER NOT NULL,
    "mca_periodo_gestion" INTEGER NOT NULL,
    "mca_periodo_mes" INTEGER NOT NULL,
    "mca_estado_aporte" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "mca_fecha_vencimiento" DATE NOT NULL,
    "mca_fecha_pago" DATE,
    "mca_planilla_salarios_id" INTEGER,
    "mca_monto_adeudado" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "mca_observaciones" TEXT,
    "mca_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "mca_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matriz_control_aportes_pkey" PRIMARY KEY ("mca_id")
);

-- CreateTable
CREATE TABLE "liquidaciones_mora" (
    "lqm_id" SERIAL NOT NULL,
    "lqm_planilla_salarios_id" INTEGER NOT NULL,
    "lqm_fecha_liquidacion" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lqm_ufv_vencimiento" DECIMAL(14,6) NOT NULL,
    "lqm_ufv_liquidacion" DECIMAL(14,6) NOT NULL,
    "lqm_factor_ufv" DECIMAL(14,8) NOT NULL,
    "lqm_monto_original" DECIMAL(14,2) NOT NULL,
    "lqm_monto_actualizado_ufv" DECIMAL(14,2) NOT NULL,
    "lqm_dias_mora" INTEGER NOT NULL,
    "lqm_tasa_interes_bcb" DECIMAL(7,4) NOT NULL,
    "lqm_intereses_mora" DECIMAL(14,2) NOT NULL,
    "lqm_multa_sobre_intereses" DECIMAL(14,2) NOT NULL,
    "lqm_total_liquidado" DECIMAL(14,2) NOT NULL,
    "lqm_estado" TEXT NOT NULL DEFAULT 'CALCULADA',
    "lqm_observaciones" TEXT,
    "lqm_usuario_id" INTEGER,
    "lqm_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "liquidaciones_mora_pkey" PRIMARY KEY ("lqm_id")
);

-- CreateTable
CREATE TABLE "sanciones_planilla" (
    "spl_id" SERIAL NOT NULL,
    "spl_planilla_salarios_id" INTEGER NOT NULL,
    "spl_fecha_limite_presentacion" DATE NOT NULL,
    "spl_fecha_presentacion" DATE NOT NULL,
    "spl_meses_atraso" INTEGER NOT NULL,
    "spl_monto_base" DECIMAL(14,2) NOT NULL,
    "spl_monto_multa" DECIMAL(14,2) NOT NULL,
    "spl_estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "spl_observaciones" TEXT,
    "spl_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sanciones_planilla_pkey" PRIMARY KEY ("spl_id")
);

-- CreateTable
CREATE TABLE "notas_aviso" (
    "nav_id" SERIAL NOT NULL,
    "nav_empresa_id" INTEGER NOT NULL,
    "nav_liquidacion_mora_id" INTEGER,
    "nav_numero_nota" TEXT NOT NULL,
    "nav_fecha_emision" DATE NOT NULL,
    "nav_fecha_vencimiento" DATE NOT NULL,
    "nav_monto_notificado" DECIMAL(14,2) NOT NULL,
    "nav_estado" TEXT NOT NULL DEFAULT 'EMITIDA',
    "nav_periodos_deudores" TEXT,
    "nav_observaciones" TEXT,
    "nav_usuario_id" INTEGER,
    "nav_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notas_aviso_pkey" PRIMARY KEY ("nav_id")
);

-- CreateTable
CREATE TABLE "notas_cargo" (
    "nca_id" SERIAL NOT NULL,
    "nca_empresa_id" INTEGER NOT NULL,
    "nca_liquidacion_mora_id" INTEGER,
    "nca_nota_aviso_id" INTEGER,
    "nca_numero_nota" TEXT NOT NULL,
    "nca_fecha_emision" DATE NOT NULL,
    "nca_monto_base" DECIMAL(14,2) NOT NULL,
    "nca_recargo_3pct" DECIMAL(14,2) NOT NULL,
    "nca_total_con_recargo" DECIMAL(14,2) NOT NULL,
    "nca_estado" TEXT NOT NULL DEFAULT 'EMITIDA',
    "nca_observaciones" TEXT,
    "nca_usuario_id" INTEGER,
    "nca_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notas_cargo_pkey" PRIMARY KEY ("nca_id")
);

-- CreateTable
CREATE TABLE "informes_coactivos" (
    "ipc_id" SERIAL NOT NULL,
    "ipc_empresa_id" INTEGER NOT NULL,
    "ipc_nota_cargo_id" INTEGER,
    "ipc_numero_informe" TEXT NOT NULL,
    "ipc_fecha_emision" DATE NOT NULL,
    "ipc_monto_coactivo" DECIMAL(14,2) NOT NULL,
    "ipc_estado_proceso" TEXT NOT NULL DEFAULT 'EN_PROCESO',
    "ipc_detalle_periodos" TEXT,
    "ipc_observaciones" TEXT,
    "ipc_abogado_id" INTEGER,
    "ipc_usuario_id" INTEGER,
    "ipc_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ipc_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "informes_coactivos_pkey" PRIMARY KEY ("ipc_id")
);

-- CreateTable
CREATE TABLE "convenios_pago" (
    "cvp_id" SERIAL NOT NULL,
    "cvp_empresa_id" INTEGER NOT NULL,
    "cvp_numero_convenio" TEXT NOT NULL,
    "cvp_fecha_suscripcion" DATE NOT NULL,
    "cvp_monto_total" DECIMAL(14,2) NOT NULL,
    "cvp_cuota_inicial" DECIMAL(14,2) NOT NULL,
    "cvp_saldo_insoluto" DECIMAL(14,2) NOT NULL,
    "cvp_numero_cuotas" INTEGER NOT NULL,
    "cvp_tasa_interes_mensual" DECIMAL(5,2) NOT NULL DEFAULT 1.00,
    "cvp_estado" TEXT NOT NULL DEFAULT 'VIGENTE',
    "cvp_cuotas_incumplidas" INTEGER NOT NULL DEFAULT 0,
    "cvp_aportes_corrientes_al_dia" BOOLEAN NOT NULL DEFAULT true,
    "cvp_observaciones" TEXT,
    "cvp_usuario_id" INTEGER,
    "cvp_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cvp_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "convenios_pago_pkey" PRIMARY KEY ("cvp_id")
);

-- CreateTable
CREATE TABLE "cuotas_convenio" (
    "cuc_id" SERIAL NOT NULL,
    "cuc_convenio_id" INTEGER NOT NULL,
    "cuc_numero_cuota" INTEGER NOT NULL,
    "cuc_fecha_vencimiento" DATE NOT NULL,
    "cuc_saldo_inicial_cuota" DECIMAL(14,2) NOT NULL,
    "cuc_interes_cuota" DECIMAL(14,2) NOT NULL,
    "cuc_capital_cuota" DECIMAL(14,2) NOT NULL,
    "cuc_total_cuota" DECIMAL(14,2) NOT NULL,
    "cuc_estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "cuc_fecha_pago" DATE,
    "cuc_monto_pagado" DECIMAL(14,2),
    "cuc_observaciones" TEXT,

    CONSTRAINT "cuotas_convenio_pkey" PRIMARY KEY ("cuc_id")
);

-- CreateTable
CREATE TABLE "bloqueos_mora" (
    "blm_id" SERIAL NOT NULL,
    "blm_empresa_id" INTEGER NOT NULL,
    "blm_fecha_inicio" DATE NOT NULL,
    "blm_fecha_fin" DATE,
    "blm_estado" TEXT NOT NULL DEFAULT 'ACTIVO',
    "blm_solo_emergencias" BOOLEAN NOT NULL DEFAULT true,
    "blm_motivo_bloqueo" TEXT,
    "blm_motivo_levantamiento" TEXT,
    "blm_usuario_activa_id" INTEGER,
    "blm_usuario_levanta_id" INTEGER,
    "blm_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "blm_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bloqueos_mora_pkey" PRIMARY KEY ("blm_id")
);

-- CreateIndex
CREATE INDEX "planillas_salarios_pls_empresa_id_pls_estado_idx" ON "planillas_salarios"("pls_empresa_id", "pls_estado");

-- CreateIndex
CREATE UNIQUE INDEX "planillas_salarios_pls_empresa_id_pls_periodo_gestion_pls_p_key" ON "planillas_salarios"("pls_empresa_id", "pls_periodo_gestion", "pls_periodo_mes");

-- CreateIndex
CREATE INDEX "detalles_aporte_dap_planilla_id_idx" ON "detalles_aporte"("dap_planilla_id");

-- CreateIndex
CREATE UNIQUE INDEX "matriz_control_aportes_mca_planilla_salarios_id_key" ON "matriz_control_aportes"("mca_planilla_salarios_id");

-- CreateIndex
CREATE INDEX "matriz_control_aportes_mca_empresa_id_mca_estado_aporte_idx" ON "matriz_control_aportes"("mca_empresa_id", "mca_estado_aporte");

-- CreateIndex
CREATE UNIQUE INDEX "matriz_control_aportes_mca_empresa_id_mca_periodo_gestion_m_key" ON "matriz_control_aportes"("mca_empresa_id", "mca_periodo_gestion", "mca_periodo_mes");

-- CreateIndex
CREATE INDEX "liquidaciones_mora_lqm_planilla_salarios_id_lqm_estado_idx" ON "liquidaciones_mora"("lqm_planilla_salarios_id", "lqm_estado");

-- CreateIndex
CREATE UNIQUE INDEX "sanciones_planilla_spl_planilla_salarios_id_key" ON "sanciones_planilla"("spl_planilla_salarios_id");

-- CreateIndex
CREATE UNIQUE INDEX "notas_aviso_nav_numero_nota_key" ON "notas_aviso"("nav_numero_nota");

-- CreateIndex
CREATE INDEX "notas_aviso_nav_empresa_id_nav_estado_idx" ON "notas_aviso"("nav_empresa_id", "nav_estado");

-- CreateIndex
CREATE UNIQUE INDEX "notas_cargo_nca_nota_aviso_id_key" ON "notas_cargo"("nca_nota_aviso_id");

-- CreateIndex
CREATE UNIQUE INDEX "notas_cargo_nca_numero_nota_key" ON "notas_cargo"("nca_numero_nota");

-- CreateIndex
CREATE INDEX "notas_cargo_nca_empresa_id_nca_estado_idx" ON "notas_cargo"("nca_empresa_id", "nca_estado");

-- CreateIndex
CREATE UNIQUE INDEX "informes_coactivos_ipc_nota_cargo_id_key" ON "informes_coactivos"("ipc_nota_cargo_id");

-- CreateIndex
CREATE UNIQUE INDEX "informes_coactivos_ipc_numero_informe_key" ON "informes_coactivos"("ipc_numero_informe");

-- CreateIndex
CREATE INDEX "informes_coactivos_ipc_empresa_id_ipc_estado_proceso_idx" ON "informes_coactivos"("ipc_empresa_id", "ipc_estado_proceso");

-- CreateIndex
CREATE UNIQUE INDEX "convenios_pago_cvp_numero_convenio_key" ON "convenios_pago"("cvp_numero_convenio");

-- CreateIndex
CREATE INDEX "convenios_pago_cvp_empresa_id_cvp_estado_idx" ON "convenios_pago"("cvp_empresa_id", "cvp_estado");

-- CreateIndex
CREATE INDEX "cuotas_convenio_cuc_convenio_id_cuc_estado_idx" ON "cuotas_convenio"("cuc_convenio_id", "cuc_estado");

-- CreateIndex
CREATE UNIQUE INDEX "cuotas_convenio_cuc_convenio_id_cuc_numero_cuota_key" ON "cuotas_convenio"("cuc_convenio_id", "cuc_numero_cuota");

-- CreateIndex
CREATE INDEX "bloqueos_mora_blm_empresa_id_blm_estado_idx" ON "bloqueos_mora"("blm_empresa_id", "blm_estado");

-- AddForeignKey
ALTER TABLE "planillas_salarios" ADD CONSTRAINT "planillas_salarios_pls_empresa_id_fkey" FOREIGN KEY ("pls_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "detalles_aporte" ADD CONSTRAINT "detalles_aporte_dap_planilla_id_fkey" FOREIGN KEY ("dap_planilla_id") REFERENCES "planillas_salarios"("pls_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriz_control_aportes" ADD CONSTRAINT "matriz_control_aportes_mca_empresa_id_fkey" FOREIGN KEY ("mca_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matriz_control_aportes" ADD CONSTRAINT "matriz_control_aportes_mca_planilla_salarios_id_fkey" FOREIGN KEY ("mca_planilla_salarios_id") REFERENCES "planillas_salarios"("pls_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "liquidaciones_mora" ADD CONSTRAINT "liquidaciones_mora_lqm_planilla_salarios_id_fkey" FOREIGN KEY ("lqm_planilla_salarios_id") REFERENCES "planillas_salarios"("pls_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sanciones_planilla" ADD CONSTRAINT "sanciones_planilla_spl_planilla_salarios_id_fkey" FOREIGN KEY ("spl_planilla_salarios_id") REFERENCES "planillas_salarios"("pls_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_aviso" ADD CONSTRAINT "notas_aviso_nav_empresa_id_fkey" FOREIGN KEY ("nav_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_aviso" ADD CONSTRAINT "notas_aviso_nav_liquidacion_mora_id_fkey" FOREIGN KEY ("nav_liquidacion_mora_id") REFERENCES "liquidaciones_mora"("lqm_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_cargo" ADD CONSTRAINT "notas_cargo_nca_empresa_id_fkey" FOREIGN KEY ("nca_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_cargo" ADD CONSTRAINT "notas_cargo_nca_liquidacion_mora_id_fkey" FOREIGN KEY ("nca_liquidacion_mora_id") REFERENCES "liquidaciones_mora"("lqm_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notas_cargo" ADD CONSTRAINT "notas_cargo_nca_nota_aviso_id_fkey" FOREIGN KEY ("nca_nota_aviso_id") REFERENCES "notas_aviso"("nav_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "informes_coactivos" ADD CONSTRAINT "informes_coactivos_ipc_empresa_id_fkey" FOREIGN KEY ("ipc_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "informes_coactivos" ADD CONSTRAINT "informes_coactivos_ipc_nota_cargo_id_fkey" FOREIGN KEY ("ipc_nota_cargo_id") REFERENCES "notas_cargo"("nca_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "convenios_pago" ADD CONSTRAINT "convenios_pago_cvp_empresa_id_fkey" FOREIGN KEY ("cvp_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cuotas_convenio" ADD CONSTRAINT "cuotas_convenio_cuc_convenio_id_fkey" FOREIGN KEY ("cuc_convenio_id") REFERENCES "convenios_pago"("cvp_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bloqueos_mora" ADD CONSTRAINT "bloqueos_mora_blm_empresa_id_fkey" FOREIGN KEY ("blm_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

