-- Fundaciones del módulo de Recursos Humanos.
-- Esta migración es aditiva: no elimina ni renombra las tablas rrhh_* ya
-- existentes, por lo que el padrón, contratos, asistencias y vacaciones
-- actuales permanecen intactos.

CREATE TABLE "rrhh_regionales" (
  "rrg_id" SERIAL NOT NULL,
  "rrg_codigo" TEXT NOT NULL,
  "rrg_nombre" TEXT NOT NULL,
  "rrg_activo" BOOLEAN NOT NULL DEFAULT true,
  "rrg_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rrg_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rrhh_regionales_pkey" PRIMARY KEY ("rrg_id")
);
CREATE UNIQUE INDEX "rrhh_regionales_rrg_codigo_key" ON "rrhh_regionales"("rrg_codigo");

CREATE TABLE "rrhh_tipos_contrato" (
  "rtc_id" SERIAL NOT NULL,
  "rtc_codigo" TEXT NOT NULL,
  "rtc_nombre" TEXT NOT NULL,
  "rtc_duracion_meses" INTEGER,
  "rtc_activo" BOOLEAN NOT NULL DEFAULT true,
  "rtc_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rtc_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rrhh_tipos_contrato_pkey" PRIMARY KEY ("rtc_id")
);
CREATE UNIQUE INDEX "rrhh_tipos_contrato_rtc_codigo_key" ON "rrhh_tipos_contrato"("rtc_codigo");

CREATE TABLE "rrhh_tipos_permiso" (
  "rtp_id" SERIAL NOT NULL,
  "rtp_codigo" TEXT NOT NULL,
  "rtp_nombre" TEXT NOT NULL,
  "rtp_con_goce_haberes" BOOLEAN NOT NULL DEFAULT true,
  "rtp_descuenta_vacacion" BOOLEAN NOT NULL DEFAULT false,
  "rtp_dias_maximos" DECIMAL(5,1),
  "rtp_activo" BOOLEAN NOT NULL DEFAULT true,
  "rtp_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rtp_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rrhh_tipos_permiso_pkey" PRIMARY KEY ("rtp_id")
);
CREATE UNIQUE INDEX "rrhh_tipos_permiso_rtp_codigo_key" ON "rrhh_tipos_permiso"("rtp_codigo");

CREATE TABLE "rrhh_tipos_documento" (
  "rtd_id" SERIAL NOT NULL,
  "rtd_codigo" TEXT NOT NULL,
  "rtd_nombre" TEXT NOT NULL,
  "rtd_obligatorio" BOOLEAN NOT NULL DEFAULT false,
  "rtd_activo" BOOLEAN NOT NULL DEFAULT true,
  "rtd_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rtd_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rrhh_tipos_documento_pkey" PRIMARY KEY ("rtd_id")
);
CREATE UNIQUE INDEX "rrhh_tipos_documento_rtd_codigo_key" ON "rrhh_tipos_documento"("rtd_codigo");

CREATE TABLE "rrhh_feriados" (
  "rfe_id" SERIAL NOT NULL,
  "rfe_fecha" DATE NOT NULL,
  "rfe_descripcion" TEXT NOT NULL,
  "rfe_tipo" TEXT NOT NULL DEFAULT 'nacional',
  "rfe_regional_id" INTEGER,
  "rfe_activo" BOOLEAN NOT NULL DEFAULT true,
  "rfe_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rfe_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rrhh_feriados_pkey" PRIMARY KEY ("rfe_id")
);
CREATE UNIQUE INDEX "rrhh_feriados_rfe_fecha_rfe_regional_id_key" ON "rrhh_feriados"("rfe_fecha", "rfe_regional_id");
CREATE INDEX "rrhh_feriados_rfe_fecha_rfe_activo_idx" ON "rrhh_feriados"("rfe_fecha", "rfe_activo");
ALTER TABLE "rrhh_feriados" ADD CONSTRAINT "rrhh_feriados_rfe_regional_id_fkey"
  FOREIGN KEY ("rfe_regional_id") REFERENCES "rrhh_regionales"("rrg_id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "rrhh_configuracion_asistencia" (
  "rca_id" SERIAL NOT NULL,
  "rca_hora_entrada" TIME(0) NOT NULL,
  "rca_hora_salida" TIME(0) NOT NULL,
  "rca_minutos_tolerancia" INTEGER NOT NULL DEFAULT 0,
  "rca_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "rrhh_configuracion_asistencia_pkey" PRIMARY KEY ("rca_id")
);

CREATE TABLE "rrhh_auditoria" (
  "rad_id" SERIAL NOT NULL,
  "rad_usuario_id" INTEGER,
  "rad_accion" TEXT NOT NULL,
  "rad_entidad" TEXT NOT NULL,
  "rad_entidad_id" INTEGER,
  "rad_detalle" TEXT,
  "rad_antes" JSONB,
  "rad_despues" JSONB,
  "rad_ip" TEXT,
  "rad_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rrhh_auditoria_pkey" PRIMARY KEY ("rad_id")
);
CREATE INDEX "rrhh_auditoria_rad_entidad_rad_entidad_id_idx" ON "rrhh_auditoria"("rad_entidad", "rad_entidad_id");
CREATE INDEX "rrhh_auditoria_rad_creado_en_idx" ON "rrhh_auditoria"("rad_creado_en");
ALTER TABLE "rrhh_auditoria" ADD CONSTRAINT "rrhh_auditoria_rad_usuario_id_fkey"
  FOREIGN KEY ("rad_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Catálogos iniciales. ON CONFLICT permite que una reinstalación no duplique registros.
INSERT INTO "rrhh_regionales" ("rrg_codigo", "rrg_nombre", "rrg_activo", "rrg_actualizado_en") VALUES
  ('LA_PAZ', 'Regional La Paz', true, CURRENT_TIMESTAMP),
  ('SANTA_CRUZ', 'Regional Santa Cruz', true, CURRENT_TIMESTAMP),
  ('COCHABAMBA', 'Regional Cochabamba', true, CURRENT_TIMESTAMP),
  ('ORURO', 'Regional Oruro', true, CURRENT_TIMESTAMP),
  ('POTOSI', 'Regional Potosí', true, CURRENT_TIMESTAMP),
  ('CHUQUISACA', 'Regional Chuquisaca', true, CURRENT_TIMESTAMP),
  ('TARIJA', 'Regional Tarija', true, CURRENT_TIMESTAMP),
  ('BENI', 'Regional Beni', true, CURRENT_TIMESTAMP),
  ('PANDO', 'Regional Pando', true, CURRENT_TIMESTAMP),
  ('OFICINA_NACIONAL', 'Oficina Nacional', true, CURRENT_TIMESTAMP)
ON CONFLICT ("rrg_codigo") DO UPDATE SET "rrg_nombre" = EXCLUDED."rrg_nombre", "rrg_activo" = true, "rrg_actualizado_en" = CURRENT_TIMESTAMP;

INSERT INTO "rrhh_tipos_contrato" ("rtc_codigo", "rtc_nombre", "rtc_duracion_meses", "rtc_activo", "rtc_actualizado_en") VALUES
  ('ITEM', 'Ítem', NULL, true, CURRENT_TIMESTAMP),
  ('LABORAL', 'Laboral', NULL, true, CURRENT_TIMESTAMP),
  ('PLAZO_FIJO', 'Plazo fijo', 12, true, CURRENT_TIMESTAMP),
  ('INDEFINIDO', 'Indefinido', NULL, true, CURRENT_TIMESTAMP),
  ('CONSULTORIA', 'Consultoría', NULL, true, CURRENT_TIMESTAMP)
ON CONFLICT ("rtc_codigo") DO UPDATE SET "rtc_nombre" = EXCLUDED."rtc_nombre", "rtc_duracion_meses" = EXCLUDED."rtc_duracion_meses", "rtc_activo" = true, "rtc_actualizado_en" = CURRENT_TIMESTAMP;

INSERT INTO "rrhh_tipos_permiso" ("rtp_codigo", "rtp_nombre", "rtp_con_goce_haberes", "rtp_descuenta_vacacion", "rtp_dias_maximos", "rtp_activo", "rtp_actualizado_en") VALUES
  ('VACACION', 'Vacación anual', true, true, NULL, true, CURRENT_TIMESTAMP),
  ('PERMISO_GOCE', 'Permiso con goce de haberes', true, false, 3, true, CURRENT_TIMESTAMP),
  ('PERMISO_SIN_GOCE', 'Permiso sin goce de haberes', false, false, NULL, true, CURRENT_TIMESTAMP),
  ('LICENCIA_MEDICA', 'Licencia médica', true, false, NULL, true, CURRENT_TIMESTAMP),
  ('COMISION', 'Comisión institucional', true, false, NULL, true, CURRENT_TIMESTAMP)
ON CONFLICT ("rtp_codigo") DO UPDATE SET "rtp_nombre" = EXCLUDED."rtp_nombre", "rtp_con_goce_haberes" = EXCLUDED."rtp_con_goce_haberes", "rtp_descuenta_vacacion" = EXCLUDED."rtp_descuenta_vacacion", "rtp_dias_maximos" = EXCLUDED."rtp_dias_maximos", "rtp_activo" = true, "rtp_actualizado_en" = CURRENT_TIMESTAMP;

INSERT INTO "rrhh_tipos_documento" ("rtd_codigo", "rtd_nombre", "rtd_obligatorio", "rtd_activo", "rtd_actualizado_en") VALUES
  ('CI', 'Cédula de identidad', true, true, CURRENT_TIMESTAMP),
  ('CV', 'Currículum vitae', false, true, CURRENT_TIMESTAMP),
  ('ANTECEDENTES', 'Certificado de antecedentes', false, true, CURRENT_TIMESTAMP),
  ('TITULO', 'Título académico', false, true, CURRENT_TIMESTAMP),
  ('OTRO', 'Otro documento', false, true, CURRENT_TIMESTAMP)
ON CONFLICT ("rtd_codigo") DO UPDATE SET "rtd_nombre" = EXCLUDED."rtd_nombre", "rtd_obligatorio" = EXCLUDED."rtd_obligatorio", "rtd_activo" = true, "rtd_actualizado_en" = CURRENT_TIMESTAMP;

INSERT INTO "rrhh_configuracion_asistencia" ("rca_id", "rca_hora_entrada", "rca_hora_salida", "rca_minutos_tolerancia", "rca_actualizado_en")
VALUES (1, '08:00', '16:00', 0, CURRENT_TIMESTAMP)
ON CONFLICT ("rca_id") DO NOTHING;

-- Rol y acceso inicial. Se reutilizan las tablas de autenticación y permisos de INTEGRA.
INSERT INTO "roles" ("rls_nombre", "rls_codigo", "rls_descripcion", "rls_estado")
VALUES ('Recursos Humanos', 'rrhh', 'Gestiona personal, contratos, asistencia, licencias y reportes de RRHH', 'activo')
ON CONFLICT ("rls_codigo") DO UPDATE SET "rls_nombre" = EXCLUDED."rls_nombre", "rls_descripcion" = EXCLUDED."rls_descripcion", "rls_estado" = 'activo';

DO $$
DECLARE
  modulo_rrhh_id INTEGER;
  admin_rol_id INTEGER;
  rrhh_rol_id INTEGER;
  menu_rrhh_id INTEGER;
BEGIN
  SELECT "mdl_id" INTO modulo_rrhh_id FROM "modulos" WHERE "mdl_ruta" = '/rrhh' ORDER BY "mdl_id" LIMIT 1;
  IF modulo_rrhh_id IS NULL THEN
    INSERT INTO "modulos" ("mdl_nombre", "mdl_descripcion", "mdl_icono", "mdl_ruta", "mdl_orden", "mdl_color", "mdl_grupo", "mdl_activo")
    VALUES ('Recursos Humanos', 'Gestión de personal, contratos, asistencia, licencias y configuración institucional', 'people-outline', '/rrhh', 90, '#f28c28', 'ADMINISTRACIÓN', true)
    RETURNING "mdl_id" INTO modulo_rrhh_id;
  ELSE
    UPDATE "modulos" SET "mdl_nombre" = 'Recursos Humanos', "mdl_descripcion" = 'Gestión de personal, contratos, asistencia, licencias y configuración institucional', "mdl_icono" = 'people-outline', "mdl_color" = '#f28c28', "mdl_grupo" = 'ADMINISTRACIÓN', "mdl_activo" = true WHERE "mdl_id" = modulo_rrhh_id;
  END IF;

  SELECT "rls_id" INTO admin_rol_id FROM "roles" WHERE "rls_codigo" = 'admin';
  SELECT "rls_id" INTO rrhh_rol_id FROM "roles" WHERE "rls_codigo" = 'rrhh';
  IF admin_rol_id IS NOT NULL THEN
    INSERT INTO "modulo_rol" ("mdl_id", "rls_id") VALUES (modulo_rrhh_id, admin_rol_id) ON CONFLICT DO NOTHING;
  END IF;
  IF rrhh_rol_id IS NOT NULL THEN
    INSERT INTO "modulo_rol" ("mdl_id", "rls_id") VALUES (modulo_rrhh_id, rrhh_rol_id) ON CONFLICT DO NOTHING;
  END IF;

  SELECT "mns_id" INTO menu_rrhh_id FROM "menus" WHERE "mns_modulo_id" = modulo_rrhh_id AND "mns_ruta" = '/rrhh' ORDER BY "mns_id" LIMIT 1;
  IF menu_rrhh_id IS NULL THEN
    INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden", "mns_activo", "mns_grupo")
    VALUES (modulo_rrhh_id, 'Gestión de personal', 'people-outline', '/rrhh', 1, true, 'PERSONAL')
    RETURNING "mns_id" INTO menu_rrhh_id;
  ELSE
    UPDATE "menus" SET "mns_nombre" = 'Gestión de personal', "mns_icono" = 'people-outline', "mns_orden" = 1, "mns_activo" = true, "mns_grupo" = 'PERSONAL' WHERE "mns_id" = menu_rrhh_id;
  END IF;

  IF admin_rol_id IS NOT NULL THEN
    INSERT INTO "menu_rol" ("mns_id", "rls_id") VALUES (menu_rrhh_id, admin_rol_id) ON CONFLICT DO NOTHING;
  END IF;
  IF rrhh_rol_id IS NOT NULL THEN
    INSERT INTO "menu_rol" ("mns_id", "rls_id") VALUES (menu_rrhh_id, rrhh_rol_id) ON CONFLICT DO NOTHING;
  END IF;
END $$;
