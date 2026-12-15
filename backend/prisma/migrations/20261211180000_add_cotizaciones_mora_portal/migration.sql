BEGIN;
-- CreateEnum
CREATE TYPE "EstadoDocumentoEmitido" AS ENUM ('VIGENTE', 'SUSTITUIDO', 'ANULADO');

-- AlterTable
ALTER TABLE "empresas" ADD COLUMN     "mpr_celular_notificaciones" TEXT,
ADD COLUMN     "mpr_correo_notificaciones" TEXT;

-- CreateTable
CREATE TABLE "planillas_salarios" (
    "codigoTramite" TEXT,
    "portalDatos" JSONB,
    "presentadaEn" TIMESTAMP(3),
    "clavePresentacion" TEXT,
    "versionPortal" INTEGER NOT NULL DEFAULT 0,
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
CREATE TABLE "expedientes_documentales" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "origen" TEXT NOT NULL,
    "referencia" TEXT NOT NULL,
    "empresa_id" INTEGER,
    "gestion" INTEGER,
    "periodo" TEXT,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expedientes_documentales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documentos_emitidos" (
    "id" SERIAL NOT NULL,
    "uuid" UUID NOT NULL,
    "codigo" TEXT NOT NULL,
    "expediente_id" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "revision_origen" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "anterior_id" INTEGER,
    "sha256" CHAR(64) NOT NULL,
    "contenido" BYTEA NOT NULL,
    "nombre" TEXT NOT NULL,
    "usuario_id" INTEGER,
    "emisor" TEXT NOT NULL,
    "emitido_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "estado" "EstadoDocumentoEmitido" NOT NULL DEFAULT 'VIGENTE',

    CONSTRAINT "documentos_emitidos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "movimientos_documentales" (
    "id" SERIAL NOT NULL,
    "documento_id" INTEGER NOT NULL,
    "usuario_id" INTEGER,
    "estado_previo" "EstadoDocumentoEmitido" NOT NULL,
    "estado_nuevo" "EstadoDocumentoEmitido" NOT NULL,
    "motivo" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_documentales_pkey" PRIMARY KEY ("id")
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
    "nca_periodo_mora" VARCHAR(7),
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

-- CreateTable
CREATE TABLE "cotizaciones_ufv" (
    "ufv_id" SERIAL NOT NULL,
    "ufv_fecha" DATE NOT NULL,
    "ufv_valor" DECIMAL(14,6) NOT NULL,
    "ufv_fuente" TEXT NOT NULL DEFAULT 'BCB',
    "ufv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ufv_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cotizaciones_ufv_pkey" PRIMARY KEY ("ufv_id")
);

-- CreateTable
CREATE TABLE "gestion_declaraciones" (
    "id" TEXT NOT NULL,
    "envioId" TEXT NOT NULL,
    "codigo" TEXT,
    "empresaId" INTEGER NOT NULL,
    "planillaId" INTEGER,
    "periodo" TEXT NOT NULL,
    "recibidoEn" TIMESTAMP(3) NOT NULL,
    "diaPresentacion" TEXT NOT NULL,
    "fechaLimite" TEXT NOT NULL,
    "fueraPlazo" BOOLEAN NOT NULL DEFAULT false,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "datos" JSONB NOT NULL,
    "pagoVerificado" JSONB,
    "excepcional" BOOLEAN NOT NULL DEFAULT false,
    "justificacionExcepcional" TEXT,

    CONSTRAINT "gestion_declaraciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_representantes_pagador" (
    "declaracionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "tipo" TEXT NOT NULL,
    "personaId" INTEGER,
    "nombre" TEXT NOT NULL,
    "documento" TEXT NOT NULL,
    "complemento" TEXT,
    "actor" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_representantes_pagador_pkey" PRIMARY KEY ("declaracionId","version")
);

-- CreateTable
CREATE TABLE "gestion_documentos" (
    "id" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "origen" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "contenido" BYTEA NOT NULL,
    "usuarioId" INTEGER,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_documentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_verificaciones" (
    "faltante" BOOLEAN NOT NULL DEFAULT false,
    "id" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "instancia" TEXT NOT NULL DEFAULT 'principal',
    "secuencia" INTEGER NOT NULL DEFAULT 0,
    "presentado" BOOLEAN NOT NULL DEFAULT false,
    "retirado" BOOLEAN NOT NULL DEFAULT false,
    "archivoId" TEXT,
    "pago" JSONB,
    "verificado" BOOLEAN NOT NULL,
    "inconsistencia" BOOLEAN NOT NULL DEFAULT false,
    "observaciones" TEXT NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "funcionario" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_verificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_reservas_comprobantes" (
    "numero" TEXT NOT NULL,
    "propietario" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_reservas_comprobantes_pkey" PRIMARY KEY ("numero")
);

-- CreateTable
CREATE TABLE "gestion_decisiones" (
    "id" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "claveOperacion" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "funcionario" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "motivo" TEXT NOT NULL,
    "checklist" JSONB NOT NULL,
    "operacionId" TEXT,

    CONSTRAINT "gestion_decisiones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_recibos" (
    "id" TEXT NOT NULL,
    "decisionId" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "total" DECIMAL(18,2) NOT NULL,
    "contenido" BYTEA,
    "datos" JSONB,
    "sello" TEXT,
    "complementaria" BYTEA,
    "numeroComplementaria" TEXT,
    "operacionId" TEXT,

    CONSTRAINT "gestion_recibos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_operaciones" (
    "id" TEXT NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'ABIERTA',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "total" DECIMAL(18,2) NOT NULL,
    "claveCierre" TEXT,
    "cerradoPor" INTEGER,
    "motivo" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_operaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_operacion_periodos" (
    "operacionId" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "periodo" TEXT NOT NULL,
    "importe" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "gestion_operacion_periodos_pkey" PRIMARY KEY ("operacionId","declaracionId")
);

-- CreateTable
CREATE TABLE "gestion_operacion_comprobantes" (
    "id" TEXT NOT NULL,
    "operacionId" TEXT NOT NULL,
    "estado" TEXT NOT NULL DEFAULT 'EN_REVISION',
    "numero" TEXT,
    "monto" DECIMAL(14,2),
    "fechaPago" TEXT,
    "fechaPresencial" TEXT,
    "banco" TEXT,
    "evidencia" TEXT,
    "motivo" TEXT,
    "usuarioId" INTEGER NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_operacion_comprobantes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_operacion_evidencias" (
    "id" TEXT NOT NULL,
    "comprobanteId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "contenido" BYTEA NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_operacion_evidencias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_eventos" (
    "id" TEXT NOT NULL,
    "declaracionId" TEXT,
    "usuarioId" INTEGER,
    "operacion" TEXT NOT NULL,
    "resultado" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_eventos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portal_accesos" (
    "empresaId" INTEGER NOT NULL,
    "numeroPatronal" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "debeCambiarPassword" BOOLEAN NOT NULL DEFAULT true,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "portal_accesos_pkey" PRIMARY KEY ("empresaId")
);

-- CreateTable
CREATE TABLE "portal_planilla_validacion" (
    "id" UUID NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "numero_patronal" TEXT NOT NULL,
    "periodo" VARCHAR(7) NOT NULL,
    "nombre_archivo" TEXT NOT NULL,
    "tamano_archivo" INTEGER NOT NULL,
    "hash_archivo" CHAR(64) NOT NULL,
    "archivo_original" BYTEA NOT NULL,
    "formato" VARCHAR(20) NOT NULL DEFAULT 'ESTANDAR',
    "metadatos" JSONB,
    "filas" JSONB NOT NULL,
    "resultado" JSONB NOT NULL,
    "estado" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portal_planilla_validacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portal_planilla_validacion_evento" (
    "id" BIGSERIAL NOT NULL,
    "borrador_id" UUID NOT NULL,
    "actor" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "detalle" JSONB NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "portal_planilla_validacion_evento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "portal_sincronizacion" (
    "empresaId" INTEGER NOT NULL,
    "version" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "portal_sincronizacion_pkey" PRIMARY KEY ("empresaId")
);

-- CreateTable
CREATE TABLE "notificaciones_mora" (
    "ntm_id" SERIAL NOT NULL,
    "ntm_empresa_id" INTEGER NOT NULL,
    "ntm_etapa_accion" TEXT NOT NULL,
    "ntm_canal" TEXT NOT NULL,
    "ntm_destinatario" TEXT NOT NULL,
    "ntm_periodos_referencia" TEXT NOT NULL,
    "ntm_clave_idempotencia" TEXT NOT NULL,
    "ntm_asunto" TEXT NOT NULL,
    "ntm_mensaje" TEXT NOT NULL,
    "ntm_estado" TEXT NOT NULL,
    "ntm_proveedor" TEXT NOT NULL,
    "ntm_respuesta_externa" JSONB,
    "ntm_error_detalle" TEXT,
    "ntm_es_automatico" BOOLEAN NOT NULL DEFAULT true,
    "ntm_usuario_id" INTEGER,
    "ntm_enviado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notificaciones_mora_pkey" PRIMARY KEY ("ntm_id")
);

-- CreateTable
CREATE TABLE "mora_cortes" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "fecha" DATE NOT NULL,
    "revision" INTEGER NOT NULL,
    "motivo" TEXT NOT NULL,
    "huella" TEXT NOT NULL,
    "completo" BOOLEAN NOT NULL,
    "total" DECIMAL(18,2) NOT NULL,
    "actualizado" DECIMAL(18,2) NOT NULL,
    "congelado" DECIMAL(18,2) NOT NULL,
    "registrado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mora_cortes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mora_cortes_periodos" (
    "id" SERIAL NOT NULL,
    "corteId" INTEGER NOT NULL,
    "periodo" VARCHAR(7) NOT NULL,
    "planillaId" INTEGER,
    "total" DECIMAL(18,2),
    "datos" JSONB NOT NULL,

    CONSTRAINT "mora_cortes_periodos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mora_congelamientos" (
    "id" SERIAL NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "corteId" INTEGER NOT NULL,
    "informeCoactivoId" INTEGER,
    "usuarioId" INTEGER NOT NULL,
    "responsable" TEXT NOT NULL,
    "fecha" DATE NOT NULL,
    "registrado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "motivo" TEXT NOT NULL,
    "referencia" TEXT,
    "nombreArchivo" TEXT,
    "respaldo" BYTEA,
    "total" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "mora_congelamientos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mora_congelamientos_periodos" (
    "empresaId" INTEGER NOT NULL,
    "periodo" VARCHAR(7) NOT NULL,
    "congelamientoId" INTEGER NOT NULL,
    "periodoCorteId" INTEGER NOT NULL,
    "total" DECIMAL(18,2) NOT NULL,
    "datos" JSONB NOT NULL,

    CONSTRAINT "mora_congelamientos_periodos_pkey" PRIMARY KEY ("empresaId","periodo")
);

-- CreateTable
CREATE TABLE "portal_metadatos_sistema" (
    "pms_clave" TEXT NOT NULL,
    "pms_valor" TEXT NOT NULL,
    "pms_hash_sha256" CHAR(64) NOT NULL,
    "pms_firma_hmac" TEXT,
    "pms_estado_integridad" TEXT NOT NULL DEFAULT 'INTEGRA',
    "pms_descripcion" TEXT,
    "pms_actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "portal_metadatos_sistema_pkey" PRIMARY KEY ("pms_clave")
);

-- CreateIndex
CREATE UNIQUE INDEX "planillas_salarios_codigoTramite_key" ON "planillas_salarios"("codigoTramite");

-- CreateIndex
CREATE UNIQUE INDEX "planillas_salarios_clavePresentacion_key" ON "planillas_salarios"("clavePresentacion");

-- CreateIndex
CREATE INDEX "planillas_salarios_pls_empresa_id_pls_estado_idx" ON "planillas_salarios"("pls_empresa_id", "pls_estado");

-- CreateIndex
CREATE UNIQUE INDEX "planillas_salarios_pls_empresa_id_pls_periodo_gestion_pls_p_key" ON "planillas_salarios"("pls_empresa_id", "pls_periodo_gestion", "pls_periodo_mes");

-- CreateIndex
CREATE UNIQUE INDEX "expedientes_documentales_uuid_key" ON "expedientes_documentales"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "expedientes_documentales_codigo_key" ON "expedientes_documentales"("codigo");

-- CreateIndex
CREATE INDEX "expedientes_documentales_empresa_id_idx" ON "expedientes_documentales"("empresa_id");

-- CreateIndex
CREATE UNIQUE INDEX "expedientes_documentales_origen_referencia_key" ON "expedientes_documentales"("origen", "referencia");

-- CreateIndex
CREATE UNIQUE INDEX "documentos_emitidos_uuid_key" ON "documentos_emitidos"("uuid");

-- CreateIndex
CREATE UNIQUE INDEX "documentos_emitidos_codigo_key" ON "documentos_emitidos"("codigo");

-- CreateIndex
CREATE INDEX "documentos_emitidos_usuario_id_idx" ON "documentos_emitidos"("usuario_id");

-- CreateIndex
CREATE INDEX "documentos_emitidos_anterior_id_idx" ON "documentos_emitidos"("anterior_id");

-- CreateIndex
CREATE UNIQUE INDEX "documentos_emitidos_expediente_id_tipo_version_key" ON "documentos_emitidos"("expediente_id", "tipo", "version");

-- CreateIndex
CREATE UNIQUE INDEX "documentos_emitidos_expediente_id_tipo_revision_origen_key" ON "documentos_emitidos"("expediente_id", "tipo", "revision_origen");

-- CreateIndex
CREATE INDEX "movimientos_documentales_documento_id_fecha_idx" ON "movimientos_documentales"("documento_id", "fecha");

-- CreateIndex
CREATE INDEX "movimientos_documentales_usuario_id_idx" ON "movimientos_documentales"("usuario_id");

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
CREATE UNIQUE INDEX "notas_cargo_nca_numero_nota_key" ON "notas_cargo"("nca_numero_nota");

-- CreateIndex
CREATE INDEX "notas_cargo_nca_empresa_id_nca_estado_idx" ON "notas_cargo"("nca_empresa_id", "nca_estado");

-- CreateIndex
CREATE UNIQUE INDEX "notas_cargo_nca_nota_aviso_id_nca_periodo_mora_key" ON "notas_cargo"("nca_nota_aviso_id", "nca_periodo_mora");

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

-- CreateIndex
CREATE UNIQUE INDEX "cotizaciones_ufv_ufv_fecha_key" ON "cotizaciones_ufv"("ufv_fecha");

-- CreateIndex
CREATE INDEX "cotizaciones_ufv_ufv_fecha_idx" ON "cotizaciones_ufv"("ufv_fecha");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_declaraciones_envioId_key" ON "gestion_declaraciones"("envioId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_declaraciones_codigo_key" ON "gestion_declaraciones"("codigo");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_estado_recibidoEn_idx" ON "gestion_declaraciones"("estado", "recibidoEn");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_estado_fueraPlazo_recibidoEn_idx" ON "gestion_declaraciones"("estado", "fueraPlazo", "recibidoEn");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_empresaId_periodo_recibidoEn_idx" ON "gestion_declaraciones"("empresaId", "periodo", "recibidoEn");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_planillaId_idx" ON "gestion_declaraciones"("planillaId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_declaraciones_id_empresaId_key" ON "gestion_declaraciones"("id", "empresaId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_documentos_declaracionId_tipo_sha256_key" ON "gestion_documentos"("declaracionId", "tipo", "sha256");

-- CreateIndex
CREATE INDEX "gestion_verificaciones_declaracionId_tipo_fecha_idx" ON "gestion_verificaciones"("declaracionId", "tipo", "fecha");

-- CreateIndex
CREATE INDEX "gestion_verificaciones_instancia_idx" ON "gestion_verificaciones"("declaracionId", "tipo", "instancia", "secuencia");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_decisiones_declaracionId_key" ON "gestion_decisiones"("declaracionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_decisiones_claveOperacion_key" ON "gestion_decisiones"("claveOperacion");

-- CreateIndex
CREATE INDEX "gestion_decisiones_operacionId_idx" ON "gestion_decisiones"("operacionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_recibos_decisionId_key" ON "gestion_recibos"("decisionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_recibos_numero_key" ON "gestion_recibos"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_recibos_numeroComplementaria_key" ON "gestion_recibos"("numeroComplementaria");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_recibos_operacionId_key" ON "gestion_recibos"("operacionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_operaciones_claveCierre_key" ON "gestion_operaciones"("claveCierre");

-- CreateIndex
CREATE INDEX "gestion_operaciones_empresaId_estado_idx" ON "gestion_operaciones"("empresaId", "estado");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_operaciones_id_empresaId_key" ON "gestion_operaciones"("id", "empresaId");

-- CreateIndex
CREATE INDEX "gestion_operacion_periodos_declaracionId_idx" ON "gestion_operacion_periodos"("declaracionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_operacion_periodos_operacionId_periodo_key" ON "gestion_operacion_periodos"("operacionId", "periodo");

-- CreateIndex
CREATE INDEX "gestion_operacion_comprobantes_operacionId_idx" ON "gestion_operacion_comprobantes"("operacionId");

-- CreateIndex
CREATE INDEX "gestion_operacion_evidencias_comprobanteId_idx" ON "gestion_operacion_evidencias"("comprobanteId");

-- CreateIndex
CREATE INDEX "gestion_eventos_declaracionId_fecha_idx" ON "gestion_eventos"("declaracionId", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "portal_accesos_numeroPatronal_key" ON "portal_accesos"("numeroPatronal");

-- CreateIndex
CREATE INDEX "portal_planilla_validacion_listado_idx" ON "portal_planilla_validacion"("empresa_id", "numero_patronal", "actualizado_en");

-- CreateIndex
CREATE UNIQUE INDEX "portal_planilla_validacion_archivo_key" ON "portal_planilla_validacion"("empresa_id", "numero_patronal", "periodo", "hash_archivo");

-- CreateIndex
CREATE INDEX "portal_planilla_validacion_evento_idx" ON "portal_planilla_validacion_evento"("borrador_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "notificaciones_mora_ntm_clave_idempotencia_key" ON "notificaciones_mora"("ntm_clave_idempotencia");

-- CreateIndex
CREATE INDEX "notificaciones_mora_ntm_empresa_id_ntm_enviado_en_idx" ON "notificaciones_mora"("ntm_empresa_id", "ntm_enviado_en");

-- CreateIndex
CREATE UNIQUE INDEX "mora_cortes_empresaId_fecha_revision_key" ON "mora_cortes"("empresaId", "fecha", "revision");

-- CreateIndex
CREATE INDEX "mora_cortes_periodos_planillaId_idx" ON "mora_cortes_periodos"("planillaId");

-- CreateIndex
CREATE UNIQUE INDEX "mora_cortes_periodos_corteId_periodo_key" ON "mora_cortes_periodos"("corteId", "periodo");

-- CreateIndex
CREATE INDEX "mora_congelamientos_empresaId_fecha_idx" ON "mora_congelamientos"("empresaId", "fecha");

-- CreateIndex
CREATE INDEX "mora_congelamientos_corteId_idx" ON "mora_congelamientos"("corteId");

-- CreateIndex
CREATE INDEX "mora_congelamientos_informeCoactivoId_idx" ON "mora_congelamientos"("informeCoactivoId");

-- CreateIndex
CREATE INDEX "mora_congelamientos_usuarioId_idx" ON "mora_congelamientos"("usuarioId");

-- CreateIndex
CREATE UNIQUE INDEX "mora_congelamientos_id_empresaId_key" ON "mora_congelamientos"("id", "empresaId");

-- CreateIndex
CREATE INDEX "mora_congelamientos_periodos_congelamientoId_empresaId_idx" ON "mora_congelamientos_periodos"("congelamientoId", "empresaId");

-- CreateIndex
CREATE INDEX "mora_congelamientos_periodos_periodoCorteId_idx" ON "mora_congelamientos_periodos"("periodoCorteId");

-- AddForeignKey
ALTER TABLE "planillas_salarios" ADD CONSTRAINT "planillas_salarios_pls_empresa_id_fkey" FOREIGN KEY ("pls_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expedientes_documentales" ADD CONSTRAINT "expedientes_documentales_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos_emitidos" ADD CONSTRAINT "documentos_emitidos_expediente_id_fkey" FOREIGN KEY ("expediente_id") REFERENCES "expedientes_documentales"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos_emitidos" ADD CONSTRAINT "documentos_emitidos_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documentos_emitidos" ADD CONSTRAINT "documentos_emitidos_anterior_id_fkey" FOREIGN KEY ("anterior_id") REFERENCES "documentos_emitidos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_documentales" ADD CONSTRAINT "movimientos_documentales_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "documentos_emitidos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_documentales" ADD CONSTRAINT "movimientos_documentales_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE RESTRICT ON UPDATE CASCADE;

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

-- AddForeignKey
ALTER TABLE "gestion_declaraciones" ADD CONSTRAINT "gestion_declaraciones_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_declaraciones" ADD CONSTRAINT "gestion_declaraciones_planillaId_fkey" FOREIGN KEY ("planillaId") REFERENCES "planillas_salarios"("pls_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_representantes_pagador" ADD CONSTRAINT "gestion_representantes_pagador_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_documentos" ADD CONSTRAINT "gestion_documentos_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_verificaciones" ADD CONSTRAINT "gestion_verificaciones_archivoId_fkey" FOREIGN KEY ("archivoId") REFERENCES "gestion_documentos"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "gestion_verificaciones" ADD CONSTRAINT "gestion_verificaciones_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_decisiones" ADD CONSTRAINT "gestion_decisiones_operacionId_fkey" FOREIGN KEY ("operacionId") REFERENCES "gestion_operaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_decisiones" ADD CONSTRAINT "gestion_decisiones_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_recibos" ADD CONSTRAINT "gestion_recibos_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "gestion_decisiones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_recibos" ADD CONSTRAINT "gestion_recibos_operacionId_fkey" FOREIGN KEY ("operacionId") REFERENCES "gestion_operaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_operaciones" ADD CONSTRAINT "gestion_operaciones_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_operacion_periodos" ADD CONSTRAINT "gestion_operacion_periodos_operacionId_empresaId_fkey" FOREIGN KEY ("operacionId", "empresaId") REFERENCES "gestion_operaciones"("id", "empresaId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_operacion_periodos" ADD CONSTRAINT "gestion_operacion_periodos_declaracionId_empresaId_fkey" FOREIGN KEY ("declaracionId", "empresaId") REFERENCES "gestion_declaraciones"("id", "empresaId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_operacion_comprobantes" ADD CONSTRAINT "gestion_operacion_comprobantes_operacionId_fkey" FOREIGN KEY ("operacionId") REFERENCES "gestion_operaciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_operacion_evidencias" ADD CONSTRAINT "gestion_operacion_evidencias_comprobanteId_fkey" FOREIGN KEY ("comprobanteId") REFERENCES "gestion_operacion_comprobantes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_eventos" ADD CONSTRAINT "gestion_eventos_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_accesos" ADD CONSTRAINT "portal_accesos_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_planilla_validacion" ADD CONSTRAINT "portal_planilla_validacion_empresa_id_fkey" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "portal_planilla_validacion_evento" ADD CONSTRAINT "portal_planilla_validacion_evento_borrador_id_fkey" FOREIGN KEY ("borrador_id") REFERENCES "portal_planilla_validacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificaciones_mora" ADD CONSTRAINT "notificaciones_mora_ntm_empresa_id_fkey" FOREIGN KEY ("ntm_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_cortes" ADD CONSTRAINT "mora_cortes_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_cortes_periodos" ADD CONSTRAINT "mora_cortes_periodos_corteId_fkey" FOREIGN KEY ("corteId") REFERENCES "mora_cortes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_cortes_periodos" ADD CONSTRAINT "mora_cortes_periodos_planillaId_fkey" FOREIGN KEY ("planillaId") REFERENCES "planillas_salarios"("pls_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos" ADD CONSTRAINT "mora_congelamientos_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos" ADD CONSTRAINT "mora_congelamientos_corteId_fkey" FOREIGN KEY ("corteId") REFERENCES "mora_cortes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos" ADD CONSTRAINT "mora_congelamientos_informeCoactivoId_fkey" FOREIGN KEY ("informeCoactivoId") REFERENCES "informes_coactivos"("ipc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos" ADD CONSTRAINT "mora_congelamientos_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("srs_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos_periodos" ADD CONSTRAINT "mora_congelamientos_periodos_congelamientoId_empresaId_fkey" FOREIGN KEY ("congelamientoId", "empresaId") REFERENCES "mora_congelamientos"("id", "empresaId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mora_congelamientos_periodos" ADD CONSTRAINT "mora_congelamientos_periodos_periodoCorteId_fkey" FOREIGN KEY ("periodoCorteId") REFERENCES "mora_cortes_periodos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
