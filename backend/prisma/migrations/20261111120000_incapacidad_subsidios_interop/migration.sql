-- Integración aditiva de incapacidad temporal, subsidios, formularios y API externa.
-- No modifica ni elimina información preexistente.

ALTER TABLE "usuarios" ADD COLUMN "srs_empresa_id" INTEGER;
ALTER TABLE "documentos_respaldo" ADD COLUMN "dcr_certificado_incapacidad_id" INTEGER;
ALTER TABLE "documentos_respaldo" ADD COLUMN "dcr_lote_desvinculacion_id" INTEGER;

CREATE TABLE "tipos_contingencia" (
  "tco_id" SERIAL PRIMARY KEY, "tco_codigo" TEXT NOT NULL UNIQUE, "tco_nombre" TEXT NOT NULL,
  "tco_descripcion" TEXT, "tco_exige_respaldo" BOOLEAN NOT NULL DEFAULT false,
  "tco_orden" INTEGER NOT NULL DEFAULT 0, "tco_activo" BOOLEAN NOT NULL DEFAULT true
);
CREATE TABLE "certificados_incapacidad" (
  "cit_id" SERIAL PRIMARY KEY, "cit_numero_certificado" TEXT NOT NULL UNIQUE,
  "cit_numero_formulario" TEXT, "cit_persona_id" INTEGER NOT NULL, "cit_afiliacion_id" INTEGER,
  "cit_empresa_id" INTEGER, "cit_medico_id" INTEGER NOT NULL, "cit_establecimiento_id" INTEGER,
  "cit_tipo_contingencia_id" INTEGER NOT NULL, "cit_diagnostico_id" INTEGER,
  "cit_diagnostico_texto" TEXT, "cit_fecha_emision" TIMESTAMP(3) NOT NULL,
  "cit_fecha_inicio" DATE NOT NULL, "cit_fecha_fin" DATE NOT NULL, "cit_cantidad_dias" INTEGER NOT NULL,
  "cit_fecha_presentacion_vigencia" TIMESTAMP(3), "cit_fecha_presentacion_empleador" TIMESTAMP(3),
  "cit_estado" TEXT NOT NULL DEFAULT 'BORRADOR', "cit_observacion" TEXT,
  "cit_usuario_registro" INTEGER, "cit_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cit_actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "transiciones_incapacidad" (
  "tri_id" SERIAL PRIMARY KEY, "tri_certificado_id" INTEGER NOT NULL, "tri_accion" TEXT NOT NULL,
  "tri_estado_anterior" TEXT, "tri_estado_nuevo" TEXT NOT NULL, "tri_usuario_id" INTEGER,
  "tri_usuario" TEXT NOT NULL, "tri_rol" TEXT, "tri_ip" TEXT, "tri_observacion" TEXT,
  "tri_fecha_hora" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "observaciones_incapacidad" (
  "obi_id" SERIAL PRIMARY KEY, "obi_certificado_id" INTEGER NOT NULL, "obi_tipo" TEXT NOT NULL,
  "obi_descripcion" TEXT NOT NULL, "obi_estado" TEXT NOT NULL DEFAULT 'ABIERTA',
  "obi_usuario" TEXT NOT NULL, "obi_usuario_id" INTEGER, "obi_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "obi_respuesta" TEXT, "obi_fecha_subsanacion" TIMESTAMP(3)
);
CREATE TABLE "altas_medicas" (
  "alm_id" SERIAL PRIMARY KEY, "alm_certificado_id" INTEGER NOT NULL UNIQUE, "alm_medico_id" INTEGER NOT NULL,
  "alm_fecha_alta" DATE NOT NULL, "alm_observacion" TEXT, "alm_usuario_id" INTEGER,
  "alm_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "reglas_subsidio" (
  "rsu_id" SERIAL PRIMARY KEY, "rsu_tipo_contingencia_id" INTEGER NOT NULL,
  "rsu_vigente_desde" DATE NOT NULL, "rsu_vigente_hasta" DATE,
  "rsu_dias_a_cargo_empleador" INTEGER NOT NULL, "rsu_porcentaje_subsidio" DECIMAL(5,2) NOT NULL,
  "rsu_tope_salarial" DECIMAL(14,2), "rsu_base_legal" TEXT, "rsu_observacion" TEXT,
  "rsu_activa" BOOLEAN NOT NULL DEFAULT true, "rsu_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "calculos_subsidio" (
  "csu_id" SERIAL PRIMARY KEY, "csu_certificado_id" INTEGER NOT NULL, "csu_regla_subsidio_id" INTEGER NOT NULL,
  "csu_salario_base" DECIMAL(14,2) NOT NULL, "csu_base_calculo" DECIMAL(14,2) NOT NULL,
  "csu_tope_aplicado" BOOLEAN NOT NULL DEFAULT false, "csu_porcentaje_aplicado" DECIMAL(5,2) NOT NULL,
  "csu_dias_totales" INTEGER NOT NULL, "csu_dias_empleador" INTEGER NOT NULL, "csu_dias_ente_gestor" INTEGER NOT NULL,
  "csu_monto_diario" DECIMAL(14,2) NOT NULL, "csu_monto_empleador" DECIMAL(14,2) NOT NULL,
  "csu_monto_ente_gestor" DECIMAL(14,2) NOT NULL, "csu_monto_total" DECIMAL(14,2) NOT NULL,
  "csu_reemplazado_por_id" INTEGER UNIQUE, "csu_usuario_id" INTEGER, "csu_usuario" TEXT NOT NULL,
  "csu_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "ausencias_laborales" (
  "aul_id" SERIAL PRIMARY KEY, "aul_certificado_id" INTEGER NOT NULL UNIQUE, "aul_empresa_id" INTEGER,
  "aul_fecha_desde" DATE NOT NULL, "aul_fecha_hasta" DATE NOT NULL, "aul_dias_ausencia" INTEGER NOT NULL,
  "aul_observacion" TEXT, "aul_usuario_id" INTEGER, "aul_usuario" TEXT NOT NULL,
  "aul_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "pagos_subsidio" (
  "psu_id" SERIAL PRIMARY KEY, "psu_certificado_id" INTEGER NOT NULL UNIQUE, "psu_calculo_subsidio_id" INTEGER NOT NULL,
  "psu_fecha_pago" DATE NOT NULL, "psu_monto_pagado" DECIMAL(14,2) NOT NULL,
  "psu_monto_reconocible" DECIMAL(14,2) NOT NULL, "psu_medio_pago" TEXT, "psu_numero_comprobante" TEXT,
  "psu_planilla_id" INTEGER, "psu_fecha_registro_planilla" TIMESTAMP(3), "psu_observacion" TEXT,
  "psu_usuario_id" INTEGER, "psu_usuario" TEXT NOT NULL, "psu_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "solicitudes_reconocimiento" (
  "sre_id" SERIAL PRIMARY KEY, "sre_numero" TEXT NOT NULL UNIQUE, "sre_certificado_id" INTEGER NOT NULL UNIQUE,
  "sre_pago_subsidio_id" INTEGER NOT NULL UNIQUE, "sre_empresa_id" INTEGER, "sre_monto_solicitado" DECIMAL(14,2) NOT NULL,
  "sre_estado" TEXT NOT NULL DEFAULT 'BORRADOR', "sre_fecha_presentacion" TIMESTAMP(3),
  "sre_fecha_resolucion" TIMESTAMP(3), "sre_motivo_resolucion" TEXT, "sre_observacion" TEXT,
  "sre_usuario_id" INTEGER, "sre_usuario" TEXT NOT NULL, "sre_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "observaciones_reconocimiento" (
  "obr_id" SERIAL PRIMARY KEY, "obr_solicitud_id" INTEGER NOT NULL, "obr_descripcion" TEXT NOT NULL,
  "obr_estado" TEXT NOT NULL DEFAULT 'ABIERTA', "obr_usuario" TEXT NOT NULL, "obr_usuario_id" INTEGER,
  "obr_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "obr_respuesta" TEXT, "obr_fecha_subsanacion" TIMESTAMP(3)
);
CREATE TABLE "compensaciones" (
  "cmp_id" SERIAL PRIMARY KEY, "cmp_solicitud_id" INTEGER NOT NULL UNIQUE, "cmp_planilla_id" INTEGER NOT NULL,
  "cmp_monto" DECIMAL(14,2) NOT NULL, "cmp_fecha_compensacion" DATE NOT NULL, "cmp_observacion" TEXT,
  "cmp_usuario_id" INTEGER, "cmp_usuario" TEXT NOT NULL, "cmp_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "formularios" (
  "frm_id" SERIAL PRIMARY KEY, "frm_serie" TEXT NOT NULL DEFAULT 'A', "frm_numero" INTEGER NOT NULL,
  "frm_estado" TEXT NOT NULL DEFAULT 'DISPONIBLE', "frm_medico_id" INTEGER, "frm_establecimiento_id" INTEGER,
  "frm_fecha_asignacion" DATE, "frm_certificado_id" INTEGER UNIQUE, "frm_fecha_uso" DATE,
  "frm_motivo" TEXT, "frm_fecha_baja" DATE, "frm_usuario_id" INTEGER,
  "frm_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "frm_actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "formularios_serie_numero_key" UNIQUE ("frm_serie", "frm_numero")
);
CREATE TABLE "movimientos_formulario" (
  "mfr_id" SERIAL PRIMARY KEY, "mfr_formulario_id" INTEGER NOT NULL, "mfr_accion" TEXT NOT NULL,
  "mfr_estado_anterior" TEXT, "mfr_estado_nuevo" TEXT NOT NULL, "mfr_medico_id" INTEGER,
  "mfr_motivo" TEXT, "mfr_usuario_id" INTEGER, "mfr_usuario" TEXT NOT NULL,
  "mfr_fecha_hora" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "lotes_desvinculacion" (
  "ldv_id" SERIAL PRIMARY KEY, "ldv_numero" TEXT NOT NULL UNIQUE, "ldv_empresa_id" INTEGER NOT NULL,
  "ldv_causal_por_defecto" TEXT, "ldv_fecha_por_defecto" DATE, "ldv_meses_cotizados" INTEGER,
  "ldv_estado" TEXT NOT NULL DEFAULT 'BORRADOR', "ldv_observacion" TEXT, "ldv_usuario_id" INTEGER,
  "ldv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "ldv_procesado_en" TIMESTAMP(3)
);
CREATE TABLE "detalles_lote_desvinculacion" (
  "dld_id" SERIAL PRIMARY KEY, "dld_lote_id" INTEGER NOT NULL, "dld_persona_id" INTEGER NOT NULL,
  "dld_causal" TEXT NOT NULL, "dld_causal_detalle" TEXT, "dld_fecha_desvinculacion" DATE NOT NULL,
  "dld_estado" TEXT NOT NULL DEFAULT 'PENDIENTE', "dld_error" TEXT, "dld_baja_id" INTEGER,
  "dld_afiliacion_cerrada_id" INTEGER, "dld_afiliacion_nueva_id" INTEGER,
  "dld_alta_procesada_en" TIMESTAMP(3), "dld_alta_usuario_id" INTEGER,
  CONSTRAINT "detalles_lote_persona_key" UNIQUE ("dld_lote_id", "dld_persona_id")
);
CREATE TABLE "api_tokens" (
  "atk_id" SERIAL PRIMARY KEY, "atk_consumidor" TEXT NOT NULL, "atk_tipo" TEXT NOT NULL,
  "atk_empresa_id" INTEGER, "atk_prefijo" TEXT NOT NULL UNIQUE, "atk_hash" TEXT NOT NULL,
  "atk_scopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], "atk_estado" TEXT NOT NULL DEFAULT 'activo',
  "atk_expira_en" TIMESTAMP(3), "atk_ultimo_uso_en" TIMESTAMP(3), "atk_notas" TEXT,
  "atk_creado_por" INTEGER, "atk_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atk_revocado_por" INTEGER, "atk_revocado_en" TIMESTAMP(3)
);
CREATE TABLE "accesos_api" (
  "aac_id" SERIAL PRIMARY KEY, "aac_token_id" INTEGER, "aac_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "aac_metodo" TEXT NOT NULL, "aac_ruta" TEXT NOT NULL, "aac_scope" TEXT, "aac_status" INTEGER NOT NULL,
  "aac_duracion_ms" INTEGER NOT NULL, "aac_ip" TEXT NOT NULL, "aac_user_agent" TEXT
);

CREATE INDEX "usuarios_srs_empresa_id_idx" ON "usuarios"("srs_empresa_id");
CREATE INDEX "certificados_incapacidad_persona_fecha_idx" ON "certificados_incapacidad"("cit_persona_id", "cit_fecha_inicio");
CREATE INDEX "certificados_incapacidad_estado_idx" ON "certificados_incapacidad"("cit_estado");
CREATE INDEX "certificados_incapacidad_empresa_idx" ON "certificados_incapacidad"("cit_empresa_id");
CREATE INDEX "reglas_subsidio_contingencia_fecha_idx" ON "reglas_subsidio"("rsu_tipo_contingencia_id", "rsu_vigente_desde");
CREATE INDEX "calculos_subsidio_certificado_idx" ON "calculos_subsidio"("csu_certificado_id");
CREATE INDEX "formularios_estado_idx" ON "formularios"("frm_estado");
CREATE INDEX "formularios_medico_estado_idx" ON "formularios"("frm_medico_id", "frm_estado");
CREATE INDEX "api_tokens_estado_idx" ON "api_tokens"("atk_estado");
CREATE INDEX "accesos_api_token_fecha_idx" ON "accesos_api"("aac_token_id", "aac_fecha");
CREATE INDEX "accesos_api_fecha_idx" ON "accesos_api"("aac_fecha");

ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_srs_empresa_id_fkey" FOREIGN KEY ("srs_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "certificados_incapacidad" ADD CONSTRAINT "cit_persona_fkey" FOREIGN KEY ("cit_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "certificados_incapacidad" ADD CONSTRAINT "cit_empresa_fkey" FOREIGN KEY ("cit_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "certificados_incapacidad" ADD CONSTRAINT "cit_medico_fkey" FOREIGN KEY ("cit_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "certificados_incapacidad" ADD CONSTRAINT "cit_contingencia_fkey" FOREIGN KEY ("cit_tipo_contingencia_id") REFERENCES "tipos_contingencia"("tco_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "certificados_incapacidad" ADD CONSTRAINT "cit_diagnostico_fkey" FOREIGN KEY ("cit_diagnostico_id") REFERENCES "diagnosticos"("dgn_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "transiciones_incapacidad" ADD CONSTRAINT "tri_certificado_fkey" FOREIGN KEY ("tri_certificado_id") REFERENCES "certificados_incapacidad"("cit_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "observaciones_incapacidad" ADD CONSTRAINT "obi_certificado_fkey" FOREIGN KEY ("obi_certificado_id") REFERENCES "certificados_incapacidad"("cit_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "altas_medicas" ADD CONSTRAINT "alm_certificado_fkey" FOREIGN KEY ("alm_certificado_id") REFERENCES "certificados_incapacidad"("cit_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "altas_medicas" ADD CONSTRAINT "alm_medico_fkey" FOREIGN KEY ("alm_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reglas_subsidio" ADD CONSTRAINT "rsu_contingencia_fkey" FOREIGN KEY ("rsu_tipo_contingencia_id") REFERENCES "tipos_contingencia"("tco_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "calculos_subsidio" ADD CONSTRAINT "csu_certificado_fkey" FOREIGN KEY ("csu_certificado_id") REFERENCES "certificados_incapacidad"("cit_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "calculos_subsidio" ADD CONSTRAINT "csu_regla_fkey" FOREIGN KEY ("csu_regla_subsidio_id") REFERENCES "reglas_subsidio"("rsu_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "calculos_subsidio" ADD CONSTRAINT "csu_reemplazo_fkey" FOREIGN KEY ("csu_reemplazado_por_id") REFERENCES "calculos_subsidio"("csu_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ausencias_laborales" ADD CONSTRAINT "aul_certificado_fkey" FOREIGN KEY ("aul_certificado_id") REFERENCES "certificados_incapacidad"("cit_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ausencias_laborales" ADD CONSTRAINT "aul_empresa_fkey" FOREIGN KEY ("aul_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "pagos_subsidio" ADD CONSTRAINT "psu_certificado_fkey" FOREIGN KEY ("psu_certificado_id") REFERENCES "certificados_incapacidad"("cit_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pagos_subsidio" ADD CONSTRAINT "psu_calculo_fkey" FOREIGN KEY ("psu_calculo_subsidio_id") REFERENCES "calculos_subsidio"("csu_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "pagos_subsidio" ADD CONSTRAINT "psu_planilla_fkey" FOREIGN KEY ("psu_planilla_id") REFERENCES "planillas_cotizacion"("plc_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "solicitudes_reconocimiento" ADD CONSTRAINT "sre_certificado_fkey" FOREIGN KEY ("sre_certificado_id") REFERENCES "certificados_incapacidad"("cit_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "solicitudes_reconocimiento" ADD CONSTRAINT "sre_pago_fkey" FOREIGN KEY ("sre_pago_subsidio_id") REFERENCES "pagos_subsidio"("psu_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "solicitudes_reconocimiento" ADD CONSTRAINT "sre_empresa_fkey" FOREIGN KEY ("sre_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "observaciones_reconocimiento" ADD CONSTRAINT "obr_solicitud_fkey" FOREIGN KEY ("obr_solicitud_id") REFERENCES "solicitudes_reconocimiento"("sre_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compensaciones" ADD CONSTRAINT "cmp_solicitud_fkey" FOREIGN KEY ("cmp_solicitud_id") REFERENCES "solicitudes_reconocimiento"("sre_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "compensaciones" ADD CONSTRAINT "cmp_planilla_fkey" FOREIGN KEY ("cmp_planilla_id") REFERENCES "planillas_cotizacion"("plc_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "formularios" ADD CONSTRAINT "frm_medico_fkey" FOREIGN KEY ("frm_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "formularios" ADD CONSTRAINT "frm_establecimiento_fkey" FOREIGN KEY ("frm_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "formularios" ADD CONSTRAINT "frm_certificado_fkey" FOREIGN KEY ("frm_certificado_id") REFERENCES "certificados_incapacidad"("cit_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "movimientos_formulario" ADD CONSTRAINT "mfr_formulario_fkey" FOREIGN KEY ("mfr_formulario_id") REFERENCES "formularios"("frm_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lotes_desvinculacion" ADD CONSTRAINT "ldv_empresa_fkey" FOREIGN KEY ("ldv_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "detalles_lote_desvinculacion" ADD CONSTRAINT "dld_lote_fkey" FOREIGN KEY ("dld_lote_id") REFERENCES "lotes_desvinculacion"("ldv_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "detalles_lote_desvinculacion" ADD CONSTRAINT "dld_persona_fkey" FOREIGN KEY ("dld_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "documentos_respaldo" ADD CONSTRAINT "dcr_certificado_incapacidad_fkey" FOREIGN KEY ("dcr_certificado_incapacidad_id") REFERENCES "certificados_incapacidad"("cit_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "documentos_respaldo" ADD CONSTRAINT "dcr_lote_desvinculacion_fkey" FOREIGN KEY ("dcr_lote_desvinculacion_id") REFERENCES "lotes_desvinculacion"("ldv_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "api_tokens" ADD CONSTRAINT "atk_empresa_fkey" FOREIGN KEY ("atk_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "accesos_api" ADD CONSTRAINT "aac_token_fkey" FOREIGN KEY ("aac_token_id") REFERENCES "api_tokens"("atk_id") ON DELETE SET NULL ON UPDATE CASCADE;
