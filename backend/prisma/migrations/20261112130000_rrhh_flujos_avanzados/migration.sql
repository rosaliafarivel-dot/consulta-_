CREATE TABLE "rrhh_expedientes" (
  "rxe_id" SERIAL PRIMARY KEY, "rxe_empleado_id" INTEGER, "rxe_codigo" TEXT NOT NULL UNIQUE,
  "rxe_modalidad" TEXT NOT NULL, "rxe_estado" TEXT NOT NULL DEFAULT 'BORRADOR', "rxe_etapa" TEXT NOT NULL DEFAULT 'RECEPCION',
  "rxe_observacion" TEXT, "rxe_requisitos" JSONB, "rxe_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rxe_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rrhh_expedientes_empleado_fkey" FOREIGN KEY ("rxe_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE SET NULL
);
CREATE INDEX "rrhh_expedientes_modalidad_estado_idx" ON "rrhh_expedientes"("rxe_modalidad", "rxe_estado");

CREATE TABLE "rrhh_permisos" (
  "rpe_id" SERIAL PRIMARY KEY, "rpe_empleado_id" INTEGER NOT NULL, "rpe_tipo_permiso_id" INTEGER,
  "rpe_fecha_inicio" DATE NOT NULL, "rpe_fecha_fin" DATE NOT NULL, "rpe_dias" DECIMAL(5,1) NOT NULL,
  "rpe_motivo" TEXT, "rpe_estado" TEXT NOT NULL DEFAULT 'PENDIENTE', "rpe_recibido_fisico" BOOLEAN NOT NULL DEFAULT false,
  "rpe_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rrhh_permisos_empleado_fkey" FOREIGN KEY ("rpe_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  CONSTRAINT "rrhh_permisos_tipo_fkey" FOREIGN KEY ("rpe_tipo_permiso_id") REFERENCES "rrhh_tipos_permiso"("rtp_id") ON DELETE SET NULL
);
CREATE INDEX "rrhh_permisos_empleado_estado_idx" ON "rrhh_permisos"("rpe_empleado_id", "rpe_estado");

CREATE TABLE "rrhh_certificados_cit" (
  "rct_id" SERIAL PRIMARY KEY, "rct_empleado_id" INTEGER NOT NULL, "rct_numero" TEXT NOT NULL UNIQUE,
  "rct_fecha_inicio" DATE NOT NULL, "rct_fecha_fin" DATE NOT NULL, "rct_dias" DECIMAL(5,1) NOT NULL,
  "rct_diagnostico" TEXT, "rct_contingencia" TEXT, "rct_centro_medico" TEXT,
  "rct_recepcion_fisica" TEXT NOT NULL DEFAULT 'PENDIENTE', "rct_estado" TEXT NOT NULL DEFAULT 'REGISTRADA',
  "rct_observacion" TEXT, "rct_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rrhh_cit_empleado_fkey" FOREIGN KEY ("rct_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE
);
CREATE INDEX "rrhh_cit_empleado_estado_idx" ON "rrhh_certificados_cit"("rct_empleado_id", "rct_estado");

CREATE TABLE "rrhh_adendas_consultoria" (
  "rac_id" SERIAL PRIMARY KEY, "rac_empleado_id" INTEGER NOT NULL, "rac_contrato_id" INTEGER,
  "rac_numero" TEXT NOT NULL UNIQUE, "rac_fecha_inicio" DATE NOT NULL, "rac_fecha_fin" DATE NOT NULL,
  "rac_monto_ajustado" DECIMAL(12,2), "rac_estado" TEXT NOT NULL DEFAULT 'VIGENTE', "rac_observacion" TEXT,
  "rac_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rrhh_adendas_empleado_fkey" FOREIGN KEY ("rac_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  CONSTRAINT "rrhh_adendas_contrato_fkey" FOREIGN KEY ("rac_contrato_id") REFERENCES "rrhh_contratos"("cpe_id") ON DELETE SET NULL
);
CREATE INDEX "rrhh_adendas_empleado_estado_idx" ON "rrhh_adendas_consultoria"("rac_empleado_id", "rac_estado");

CREATE TABLE "rrhh_informes_consultoria" (
  "ric_id" SERIAL PRIMARY KEY, "ric_empleado_id" INTEGER NOT NULL, "ric_periodo" DATE NOT NULL,
  "ric_honorarios" DECIMAL(12,2), "ric_estado" TEXT NOT NULL DEFAULT 'PENDIENTE_REVISION', "ric_documentos" JSONB,
  "ric_observacion" TEXT, "ric_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rrhh_informes_empleado_fkey" FOREIGN KEY ("ric_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  CONSTRAINT "rrhh_informes_empleado_periodo_key" UNIQUE ("ric_empleado_id", "ric_periodo")
);

CREATE TABLE "rrhh_declaraciones_juradas" (
  "rdj_id" SERIAL PRIMARY KEY, "rdj_empleado_id" INTEGER NOT NULL, "rdj_gestion" INTEGER NOT NULL,
  "rdj_fecha_limite" DATE, "rdj_fecha_entrega" DATE, "rdj_regimen" TEXT NOT NULL, "rdj_estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
  "rdj_observacion" TEXT, "rdj_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rrhh_declaraciones_empleado_fkey" FOREIGN KEY ("rdj_empleado_id") REFERENCES "rrhh_empleados"("pem_id") ON DELETE CASCADE,
  CONSTRAINT "rrhh_declaraciones_empleado_gestion_key" UNIQUE ("rdj_empleado_id", "rdj_gestion")
);
