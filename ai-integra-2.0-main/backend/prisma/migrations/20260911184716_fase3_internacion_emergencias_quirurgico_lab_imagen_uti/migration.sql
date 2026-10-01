-- CreateTable
CREATE TABLE "camas" (
    "cms_id" SERIAL NOT NULL,
    "cms_numero" TEXT NOT NULL,
    "cms_servicio" TEXT NOT NULL,
    "cms_tipo" TEXT NOT NULL,
    "cms_establecimiento_id" INTEGER NOT NULL,
    "cms_piso" INTEGER NOT NULL,
    "cms_sala" TEXT NOT NULL,
    "cms_estado" TEXT NOT NULL DEFAULT 'disponible',

    CONSTRAINT "camas_pkey" PRIMARY KEY ("cms_id")
);

-- CreateTable
CREATE TABLE "quirofanos" (
    "qrf_id" SERIAL NOT NULL,
    "qrf_nombre" TEXT NOT NULL,
    "qrf_establecimiento_id" INTEGER NOT NULL,
    "qrf_tipo_cirugia" TEXT NOT NULL,
    "qrf_estado" TEXT NOT NULL DEFAULT 'disponible',
    "qrf_activo" BOOLEAN NOT NULL DEFAULT true,
    "eliminado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "quirofanos_pkey" PRIMARY KEY ("qrf_id")
);

-- CreateTable
CREATE TABLE "equipos_imagen" (
    "eqp_id" SERIAL NOT NULL,
    "eqp_nombre" TEXT NOT NULL,
    "eqp_tipo" TEXT NOT NULL,
    "eqp_marca" TEXT NOT NULL,
    "eqp_modelo" TEXT NOT NULL,
    "eqp_sala" TEXT NOT NULL,
    "eqp_estado" TEXT NOT NULL DEFAULT 'operativo',

    CONSTRAINT "equipos_imagen_pkey" PRIMARY KEY ("eqp_id")
);

-- CreateTable
CREATE TABLE "equipos_lab" (
    "eql_id" SERIAL NOT NULL,
    "eql_codigo" TEXT NOT NULL,
    "eql_nombre" TEXT NOT NULL,
    "eql_marca" TEXT NOT NULL,
    "eql_modelo" TEXT NOT NULL,
    "eql_serie" TEXT NOT NULL,
    "eql_categoria" TEXT NOT NULL,
    "eql_ubicacion" TEXT NOT NULL,
    "eql_fecha_adquisicion" DATE NOT NULL,
    "eql_fecha_ultimo_mantenimiento" DATE NOT NULL,
    "eql_fecha_proximo_mantenimiento" DATE NOT NULL,
    "eql_estado" TEXT NOT NULL DEFAULT 'operativo',

    CONSTRAINT "equipos_lab_pkey" PRIMARY KEY ("eql_id")
);

-- CreateTable
CREATE TABLE "estudios_lab" (
    "est_id" SERIAL NOT NULL,
    "est_codigo" TEXT NOT NULL,
    "est_nombre" TEXT NOT NULL,
    "est_categoria" TEXT NOT NULL,
    "est_muestra" TEXT NOT NULL,
    "est_tiempo_horas" INTEGER NOT NULL,
    "est_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "estudios_lab_pkey" PRIMARY KEY ("est_id")
);

-- CreateTable
CREATE TABLE "camas_uti" (
    "cut_id" SERIAL NOT NULL,
    "cut_numero" TEXT NOT NULL,
    "cut_sector" TEXT NOT NULL,
    "cut_paciente" TEXT,
    "cut_ci" TEXT,
    "cut_diagnostico" TEXT,
    "cut_medico" TEXT,
    "cut_dias_internado" INTEGER NOT NULL DEFAULT 0,
    "cut_estado" TEXT NOT NULL DEFAULT 'disponible',
    "cut_pa" TEXT NOT NULL DEFAULT '-',
    "cut_spo2" INTEGER NOT NULL DEFAULT 0,
    "cut_fc" INTEGER NOT NULL DEFAULT 0,
    "cut_temp" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "cut_fr" INTEGER NOT NULL DEFAULT 0,
    "cut_eliminado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "camas_uti_pkey" PRIMARY KEY ("cut_id")
);

-- CreateTable
CREATE TABLE "equipos_uti" (
    "equ_id" SERIAL NOT NULL,
    "equ_nombre" TEXT NOT NULL,
    "equ_tipo" TEXT NOT NULL,
    "equ_marca" TEXT NOT NULL,
    "equ_cama" TEXT,
    "equ_estado" TEXT NOT NULL DEFAULT 'operativo',
    "equ_cantidad" INTEGER NOT NULL DEFAULT 1,
    "equ_numero_serie" TEXT NOT NULL,
    "equ_eliminado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "equipos_uti_pkey" PRIMARY KEY ("equ_id")
);

-- CreateTable
CREATE TABLE "monitoreo_uti" (
    "mtu_id" SERIAL NOT NULL,
    "mtu_paciente" TEXT NOT NULL,
    "mtu_cama" TEXT NOT NULL,
    "mtu_ci" TEXT NOT NULL,
    "mtu_pa" TEXT NOT NULL,
    "mtu_spo2" INTEGER NOT NULL,
    "mtu_fc" INTEGER NOT NULL,
    "mtu_temp" DOUBLE PRECISION NOT NULL,
    "mtu_fr" INTEGER NOT NULL,
    "mtu_vm" BOOLEAN NOT NULL DEFAULT false,
    "mtu_glasgow" INTEGER NOT NULL,
    "mtu_diuresis" TEXT NOT NULL,
    "mtu_ultima_actualizacion" TEXT NOT NULL,
    "mtu_alertas" TEXT[],

    CONSTRAINT "monitoreo_uti_pkey" PRIMARY KEY ("mtu_id")
);

-- CreateTable
CREATE TABLE "programacion_quirurgica" (
    "crg_id" SERIAL NOT NULL,
    "crg_paciente" TEXT NOT NULL,
    "crg_ci" TEXT NOT NULL,
    "crg_quirofano" TEXT NOT NULL,
    "crg_cirujano" TEXT NOT NULL,
    "crg_procedimiento" TEXT NOT NULL,
    "crg_diagnostico" TEXT NOT NULL,
    "crg_fecha" DATE NOT NULL,
    "crg_hora" TEXT NOT NULL,
    "crg_tipo" TEXT NOT NULL,
    "crg_estado" TEXT NOT NULL DEFAULT 'programada',
    "crg_eliminado" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "programacion_quirurgica_pkey" PRIMARY KEY ("crg_id")
);

-- CreateTable
CREATE TABLE "checklist_preoperatorio" (
    "pre_id" SERIAL NOT NULL,
    "pre_paciente" TEXT NOT NULL,
    "pre_ci" TEXT NOT NULL,
    "pre_cirugia" TEXT NOT NULL,
    "pre_fecha" DATE NOT NULL,
    "pre_items" JSONB NOT NULL,

    CONSTRAINT "checklist_preoperatorio_pkey" PRIMARY KEY ("pre_id")
);

-- CreateTable
CREATE TABLE "postoperatorio" (
    "pop_id" SERIAL NOT NULL,
    "pop_paciente" TEXT NOT NULL,
    "pop_ci" TEXT NOT NULL,
    "pop_procedimiento" TEXT NOT NULL,
    "pop_cirujano" TEXT NOT NULL,
    "pop_hora_fin" TEXT NOT NULL,
    "pop_sala" TEXT NOT NULL,
    "pop_estado" TEXT NOT NULL DEFAULT 'recuperacion',
    "pop_horas_postop" INTEGER NOT NULL DEFAULT 0,
    "pop_pa" TEXT NOT NULL,
    "pop_spo2" INTEGER NOT NULL,
    "pop_fc" INTEGER NOT NULL,

    CONSTRAINT "postoperatorio_pkey" PRIMARY KEY ("pop_id")
);

-- CreateTable
CREATE TABLE "pacientes_internados" (
    "ntr_id" SERIAL NOT NULL,
    "ntr_nombre" TEXT NOT NULL,
    "ntr_ci" TEXT NOT NULL,
    "ntr_edad" INTEGER NOT NULL,
    "ntr_cama" TEXT NOT NULL,
    "ntr_servicio" TEXT NOT NULL,
    "ntr_medico" TEXT NOT NULL,
    "ntr_diagnostico" TEXT NOT NULL,
    "ntr_fecha_ingreso" DATE NOT NULL,
    "ntr_dias_internado" INTEGER NOT NULL DEFAULT 0,
    "ntr_estado" TEXT NOT NULL DEFAULT 'activa',

    CONSTRAINT "pacientes_internados_pkey" PRIMARY KEY ("ntr_id")
);

-- CreateTable
CREATE TABLE "evoluciones_medicas" (
    "vlc_id" SERIAL NOT NULL,
    "vlc_paciente_id" INTEGER NOT NULL,
    "vlc_fecha" DATE NOT NULL,
    "vlc_hora" TEXT NOT NULL,
    "vlc_medico" TEXT NOT NULL,
    "vlc_subjetivo" TEXT NOT NULL,
    "vlc_objetivo" TEXT NOT NULL,
    "vlc_plan" TEXT NOT NULL,

    CONSTRAINT "evoluciones_medicas_pkey" PRIMARY KEY ("vlc_id")
);

-- CreateTable
CREATE TABLE "asignaciones_dieta" (
    "dta_id" SERIAL NOT NULL,
    "dta_nombre" TEXT NOT NULL,
    "dta_cama" TEXT NOT NULL,
    "dta_dieta" TEXT NOT NULL,
    "dta_restricciones" TEXT NOT NULL,
    "dta_desde" DATE NOT NULL,
    "dta_historial" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "asignaciones_dieta_pkey" PRIMARY KEY ("dta_id")
);

-- CreateTable
CREATE TABLE "kardex_pacientes" (
    "kdx_id" SERIAL NOT NULL,
    "kdx_nombre" TEXT NOT NULL,
    "kdx_cama" TEXT NOT NULL,
    "kdx_diagnostico" TEXT NOT NULL,
    "kdx_medicamentos" JSONB NOT NULL,

    CONSTRAINT "kardex_pacientes_pkey" PRIMARY KEY ("kdx_id")
);

-- CreateTable
CREATE TABLE "solicitudes_alta" (
    "alt_id" SERIAL NOT NULL,
    "alt_nombre" TEXT NOT NULL,
    "alt_ci" TEXT NOT NULL,
    "alt_cama" TEXT NOT NULL,
    "alt_medico" TEXT NOT NULL,
    "alt_diagnostico" TEXT NOT NULL,
    "alt_fecha_ingreso" DATE NOT NULL,
    "alt_dias_internado" INTEGER NOT NULL,
    "alt_estado_alta" TEXT NOT NULL DEFAULT 'pendiente',

    CONSTRAINT "solicitudes_alta_pkey" PRIMARY KEY ("alt_id")
);

-- CreateTable
CREATE TABLE "triaje" (
    "trj_id" SERIAL NOT NULL,
    "trj_nombre" TEXT NOT NULL,
    "trj_ci" TEXT NOT NULL,
    "trj_edad" INTEGER NOT NULL,
    "trj_genero" TEXT NOT NULL,
    "trj_nivel" TEXT NOT NULL,
    "trj_color" TEXT NOT NULL,
    "trj_motivo" TEXT NOT NULL,
    "trj_hora_ingreso" TEXT NOT NULL,
    "trj_estado" TEXT NOT NULL DEFAULT 'espera',
    "trj_urgente" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "triaje_pkey" PRIMARY KEY ("trj_id")
);

-- CreateTable
CREATE TABLE "pacientes_observacion" (
    "obs_id" SERIAL NOT NULL,
    "obs_nombre" TEXT NOT NULL,
    "obs_ci" TEXT NOT NULL,
    "obs_cama" TEXT NOT NULL,
    "obs_diagnostico" TEXT NOT NULL,
    "obs_hora_ingreso" TEXT NOT NULL,
    "obs_medico" TEXT NOT NULL,
    "obs_estado" TEXT NOT NULL DEFAULT 'estable',
    "obs_horas_en_observacion" INTEGER NOT NULL DEFAULT 0,
    "obs_historial" JSONB NOT NULL DEFAULT '[]',
    "obs_dado_de_alta" BOOLEAN NOT NULL DEFAULT false,
    "obs_fecha_alta" TIMESTAMP(3),

    CONSTRAINT "pacientes_observacion_pkey" PRIMARY KEY ("obs_id")
);

-- CreateTable
CREATE TABLE "recursos_emergencia" (
    "rec_id" SERIAL NOT NULL,
    "rec_nombre" TEXT NOT NULL,
    "rec_categoria" TEXT NOT NULL,
    "rec_disponible" INTEGER NOT NULL,
    "rec_total" INTEGER NOT NULL,
    "rec_unidad" TEXT NOT NULL,

    CONSTRAINT "recursos_emergencia_pkey" PRIMARY KEY ("rec_id")
);

-- CreateTable
CREATE TABLE "solicitudes_lab" (
    "sol_id" SERIAL NOT NULL,
    "sol_paciente" TEXT NOT NULL,
    "sol_ci" TEXT NOT NULL,
    "sol_estudios" TEXT[],
    "sol_medico_solicitante" TEXT NOT NULL,
    "sol_fecha" DATE NOT NULL,
    "sol_hora" TEXT NOT NULL,
    "sol_estado" TEXT NOT NULL DEFAULT 'pendiente',
    "sol_urgente" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "solicitudes_lab_pkey" PRIMARY KEY ("sol_id")
);

-- CreateTable
CREATE TABLE "muestras_lab" (
    "mst_id" SERIAL NOT NULL,
    "mst_solicitud_id" INTEGER NOT NULL,
    "mst_paciente" TEXT NOT NULL,
    "mst_ci" TEXT NOT NULL,
    "mst_tipo" TEXT NOT NULL,
    "mst_estudio" TEXT NOT NULL,
    "mst_hora" TEXT NOT NULL,
    "mst_estado" TEXT NOT NULL DEFAULT 'pendiente',

    CONSTRAINT "muestras_lab_pkey" PRIMARY KEY ("mst_id")
);

-- CreateTable
CREATE TABLE "resultados_lab" (
    "rsl_id" SERIAL NOT NULL,
    "rsl_paciente" TEXT NOT NULL,
    "rsl_ci" TEXT NOT NULL,
    "rsl_estudio" TEXT NOT NULL,
    "rsl_fecha" DATE NOT NULL,
    "rsl_valores" JSONB NOT NULL,
    "rsl_estado" TEXT NOT NULL DEFAULT 'pendiente',
    "rsl_medico_solicitante" TEXT NOT NULL,

    CONSTRAINT "resultados_lab_pkey" PRIMARY KEY ("rsl_id")
);

-- CreateTable
CREATE TABLE "solicitudes_imagen" (
    "sim_id" SERIAL NOT NULL,
    "sim_paciente" TEXT NOT NULL,
    "sim_ci" TEXT NOT NULL,
    "sim_estudio" TEXT NOT NULL,
    "sim_tipo" TEXT NOT NULL,
    "sim_medico_solicitante" TEXT NOT NULL,
    "sim_fecha" DATE NOT NULL,
    "sim_estado" TEXT NOT NULL DEFAULT 'pendiente',
    "sim_urgente" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "solicitudes_imagen_pkey" PRIMARY KEY ("sim_id")
);

-- CreateTable
CREATE TABLE "programacion_imagen" (
    "pim_id" SERIAL NOT NULL,
    "pim_paciente" TEXT NOT NULL,
    "pim_ci" TEXT NOT NULL,
    "pim_estudio" TEXT NOT NULL,
    "pim_equipo" TEXT NOT NULL,
    "pim_fecha" DATE NOT NULL,
    "pim_hora" TEXT NOT NULL,
    "pim_estado" TEXT NOT NULL DEFAULT 'programada',

    CONSTRAINT "programacion_imagen_pkey" PRIMARY KEY ("pim_id")
);

-- CreateTable
CREATE TABLE "informes_imagen" (
    "inf_id" SERIAL NOT NULL,
    "inf_paciente" TEXT NOT NULL,
    "inf_ci" TEXT NOT NULL,
    "inf_estudio" TEXT NOT NULL,
    "inf_fecha" DATE NOT NULL,
    "inf_radiologo" TEXT NOT NULL,
    "inf_hallazgos" TEXT NOT NULL,
    "inf_conclusion" TEXT NOT NULL,
    "inf_estado" TEXT NOT NULL DEFAULT 'borrador',

    CONSTRAINT "informes_imagen_pkey" PRIMARY KEY ("inf_id")
);

-- CreateTable
CREATE TABLE "eventos_trazabilidad" (
    "trz_id" SERIAL NOT NULL,
    "trz_fecha" DATE NOT NULL,
    "trz_hora" TEXT NOT NULL,
    "trz_usuario" TEXT NOT NULL,
    "trz_tipo" TEXT NOT NULL,
    "trz_accion" TEXT NOT NULL,
    "trz_modulo" TEXT NOT NULL,
    "trz_detalle" TEXT NOT NULL,
    "trz_ip" TEXT NOT NULL,

    CONSTRAINT "eventos_trazabilidad_pkey" PRIMARY KEY ("trz_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "equipos_lab_eql_codigo_key" ON "equipos_lab"("eql_codigo");

-- CreateIndex
CREATE UNIQUE INDEX "estudios_lab_est_codigo_key" ON "estudios_lab"("est_codigo");
