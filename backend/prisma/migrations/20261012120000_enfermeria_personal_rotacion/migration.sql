-- Gestión de turnos y rotación del personal de ENFERMERÍA.
-- Padrón propio de enfermería: se amplía "enfermeras" y NO se enlaza con rrhh_empleados.

ALTER TABLE "enfermeras"
  ADD COLUMN IF NOT EXISTS "enf_categoria" TEXT NOT NULL DEFAULT 'Lic.',
  ADD COLUMN IF NOT EXISTS "enf_vinculo" TEXT,
  ADD COLUMN IF NOT EXISTS "enf_no_sabados" BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS "enf_fecha_ingreso" DATE,
  ADD COLUMN IF NOT EXISTS "enf_fecha_baja" DATE;
ALTER TABLE "enfermeras" ALTER COLUMN "enf_apellido_materno" DROP NOT NULL;
ALTER TABLE "enfermeras" ALTER COLUMN "enf_registro_profesional" DROP NOT NULL;
ALTER TABLE "enfermeras" ALTER COLUMN "enf_telefono" DROP NOT NULL;
ALTER TABLE "enfermeras" ALTER COLUMN "enf_email" DROP NOT NULL;

CREATE TABLE "enfermeria_servicios" (
  "ens_id" SERIAL PRIMARY KEY,
  "ens_codigo" TEXT NOT NULL UNIQUE,
  "ens_nombre" TEXT NOT NULL,
  "ens_tipo" TEXT NOT NULL DEFAULT 'internacion',
  "ens_orden" INTEGER NOT NULL DEFAULT 0,
  "ens_activo" BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE "enfermeria_grupos" (
  "eng_id" SERIAL PRIMARY KEY,
  "eng_codigo" TEXT NOT NULL UNIQUE,
  "eng_nombre" TEXT NOT NULL,
  "eng_color" TEXT NOT NULL DEFAULT '#9e9e9e',
  "eng_fecha_ancla" DATE,
  "eng_supervisor_id" INTEGER REFERENCES "enfermeras"("enf_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "eng_activo" BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE "enfermeria_tipos_turno" (
  "etu_id" SERIAL PRIMARY KEY,
  "etu_codigo" TEXT NOT NULL UNIQUE,
  "etu_nombre" TEXT NOT NULL,
  "etu_hora_ingreso" TEXT NOT NULL,
  "etu_hora_salida" TEXT NOT NULL,
  "etu_horas" INTEGER NOT NULL,
  "etu_activo" BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE "enfermeria_puestos" (
  "eps_id" SERIAL PRIMARY KEY,
  "eps_servicio_id" INTEGER NOT NULL REFERENCES "enfermeria_servicios"("ens_id") ON UPDATE CASCADE,
  "eps_grupo_id" INTEGER REFERENCES "enfermeria_grupos"("eng_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "eps_tipo_turno_id" INTEGER NOT NULL REFERENCES "enfermeria_tipos_turno"("etu_id") ON UPDATE CASCADE,
  "eps_patron" TEXT NOT NULL DEFAULT 'grupo',
  "eps_categoria" TEXT NOT NULL DEFAULT 'Lic.',
  "eps_personal_id" INTEGER REFERENCES "enfermeras"("enf_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "eps_hora_ingreso" TEXT,
  "eps_hora_salida" TEXT,
  "eps_desde" DATE NOT NULL DEFAULT CURRENT_DATE,
  "eps_hasta" DATE,
  "eps_observacion" TEXT
);
CREATE INDEX "enfermeria_puestos_grupo_servicio_idx" ON "enfermeria_puestos"("eps_grupo_id", "eps_servicio_id");
CREATE INDEX "enfermeria_puestos_personal_idx" ON "enfermeria_puestos"("eps_personal_id");

CREATE TABLE "enfermeria_roles_mensuales" (
  "erm_id" SERIAL PRIMARY KEY,
  "erm_anio" INTEGER NOT NULL,
  "erm_mes" INTEGER NOT NULL,
  "erm_estado" TEXT NOT NULL DEFAULT 'borrador',
  "erm_elaborado_por" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "erm_aprobado_por" TEXT,
  "erm_firmado_en" TIMESTAMP(3),
  "erm_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "enfermeria_roles_mensuales_anio_mes_key" UNIQUE ("erm_anio", "erm_mes")
);

CREATE TABLE "enfermeria_rol_turnos" (
  "ert_id" SERIAL PRIMARY KEY,
  "ert_rol_id" INTEGER NOT NULL REFERENCES "enfermeria_roles_mensuales"("erm_id") ON DELETE CASCADE ON UPDATE CASCADE,
  "ert_fecha" DATE NOT NULL,
  "ert_personal_id" INTEGER REFERENCES "enfermeras"("enf_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "ert_reemplaza_a_id" INTEGER REFERENCES "enfermeras"("enf_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "ert_servicio_id" INTEGER NOT NULL REFERENCES "enfermeria_servicios"("ens_id") ON UPDATE CASCADE,
  "ert_grupo_id" INTEGER REFERENCES "enfermeria_grupos"("eng_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "ert_tipo_turno_id" INTEGER NOT NULL REFERENCES "enfermeria_tipos_turno"("etu_id") ON UPDATE CASCADE,
  "ert_categoria" TEXT NOT NULL DEFAULT 'Lic.',
  "ert_estado" TEXT NOT NULL DEFAULT 'cubierto',
  "ert_observacion" TEXT,
  CONSTRAINT "enfermeria_rol_turnos_personal_fecha_key" UNIQUE ("ert_personal_id", "ert_fecha")
);
CREATE INDEX "enfermeria_rol_turnos_rol_fecha_idx" ON "enfermeria_rol_turnos"("ert_rol_id", "ert_fecha");
CREATE INDEX "enfermeria_rol_turnos_servicio_fecha_idx" ON "enfermeria_rol_turnos"("ert_servicio_id", "ert_fecha");

CREATE TABLE "enfermeria_novedades" (
  "eno_id" SERIAL PRIMARY KEY,
  "eno_personal_id" INTEGER NOT NULL REFERENCES "enfermeras"("enf_id") ON DELETE CASCADE ON UPDATE CASCADE,
  "eno_tipo" TEXT NOT NULL,
  "eno_desde" DATE NOT NULL,
  "eno_hasta" DATE NOT NULL,
  "eno_observacion" TEXT,
  "eno_usuario_id" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "eno_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "enfermeria_novedades_personal_fechas_idx" ON "enfermeria_novedades"("eno_personal_id", "eno_desde", "eno_hasta");

CREATE TABLE "enfermeria_rotaciones" (
  "erot_id" SERIAL PRIMARY KEY,
  "erot_personal_id" INTEGER NOT NULL REFERENCES "enfermeras"("enf_id") ON DELETE CASCADE ON UPDATE CASCADE,
  "erot_tipo" TEXT NOT NULL,
  "erot_fecha" DATE NOT NULL,
  "erot_origen_servicio_id" INTEGER REFERENCES "enfermeria_servicios"("ens_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "erot_origen_grupo_id" INTEGER REFERENCES "enfermeria_grupos"("eng_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "erot_destino_servicio_id" INTEGER REFERENCES "enfermeria_servicios"("ens_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "erot_destino_grupo_id" INTEGER REFERENCES "enfermeria_grupos"("eng_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "erot_motivo" TEXT,
  "erot_usuario_id" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "erot_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "enfermeria_rotaciones_personal_fecha_idx" ON "enfermeria_rotaciones"("erot_personal_id", "erot_fecha");
CREATE INDEX "enfermeria_rotaciones_fecha_idx" ON "enfermeria_rotaciones"("erot_fecha");

-- Catálogos iniciales (según el rol de turnos del hospital)
INSERT INTO "enfermeria_servicios" ("ens_codigo","ens_nombre","ens_tipo","ens_orden") VALUES
('EMERG','Emergencias / Triaje','critico',1),
('CIR1','1er piso - Cirugía','internacion',2),
('UTIA','UTI crítico adulto','critico',3),
('UTIINT','UTI intermedio - Pre partos y partos','critico',4),
('UTIN','Unidad terapia intensiva neonatal','critico',5),
('UCIN','UCIN intermedio','critico',6),
('QUIR','Quirófano','quirurgico',7),
('CEYE','Central de esterilización','apoyo',8),
('MEDINT4','4to piso - Med. interna','internacion',9),
('GINPED5','5to piso - Gin-Obst. y Pediatría','internacion',10),
('HEMO','Hemodiálisis','apoyo',11),
('ENDO','Endoscopia - Cirugía','apoyo',12),
('POSTANES','Cuidados post anestésicos','apoyo',13),
('JEFAT','Jefatura de enfermería','administrativo',14),
('SUPGEN','Supervisión general','administrativo',15),
('CONSUL','Consultorios (Cardiología, ORL, otros)','consulta_externa',16);

INSERT INTO "enfermeria_grupos" ("eng_codigo","eng_nombre","eng_color","eng_fecha_ancla") VALUES
('A','Grupo A','#f9a825','2026-10-01'),
('B','Grupo B','#ec407a','2026-10-02'),
('C','Grupo C','#43a047','2026-10-03'),
('D','Grupo D','#1e88e5','2026-10-04');

INSERT INTO "enfermeria_tipos_turno" ("etu_codigo","etu_nombre","etu_hora_ingreso","etu_hora_salida","etu_horas") VALUES
('24H','Turno de 24 horas','07:15','07:15',24),
('12H','Turno de 12 horas','07:15','19:15',12),
('LV8','Lunes a viernes (8 horas)','07:15','15:15',8),
('LV6','Lunes a viernes (6 horas)','07:15','13:15',6);

-- Rol de jefatura de enfermería (edita roles, personal y rotaciones)
INSERT INTO "roles" ("rls_id","rls_nombre","rls_codigo","rls_descripcion","rls_estado")
SELECT COALESCE(MAX("rls_id"),0)+1, 'Jefatura de Enfermería', 'jefatura_enfermeria', 'Gestiona rol de turnos y rotación del personal de enfermería', 'activo' FROM "roles"
WHERE NOT EXISTS (SELECT 1 FROM "roles" WHERE "rls_codigo" = 'jefatura_enfermeria');
SELECT setval(pg_get_serial_sequence('roles','rls_id'), GREATEST((SELECT MAX("rls_id") FROM "roles"),1));
INSERT INTO "modulo_rol" ("mdl_id","rls_id") SELECT 27, "rls_id" FROM "roles" WHERE "rls_codigo" = 'jefatura_enfermeria' ON CONFLICT DO NOTHING;

-- Menús del módulo Enfermería
INSERT INTO "menus" ("mns_id","mns_modulo_id","mns_nombre","mns_icono","mns_ruta","mns_padre_id","mns_orden","mns_activo") VALUES
(2712,27,'Personal de enfermería','people-outline','/enfermeria/personal',NULL,12,TRUE),
(2713,27,'Rol mensual','calendar-number-outline','/enfermeria/rol-mensual',NULL,13,TRUE),
(2714,27,'Rotaciones','swap-horizontal-outline','/enfermeria/rotaciones',NULL,14,TRUE),
(2715,27,'Novedades del personal','alert-circle-outline','/enfermeria/novedades',NULL,15,TRUE),
(2716,27,'Informes de turnos y rotación','bar-chart-outline','/enfermeria/informes-turnos',NULL,16,TRUE)
ON CONFLICT ("mns_id") DO UPDATE SET "mns_nombre"=EXCLUDED."mns_nombre","mns_icono"=EXCLUDED."mns_icono","mns_ruta"=EXCLUDED."mns_ruta","mns_orden"=EXCLUDED."mns_orden","mns_activo"=EXCLUDED."mns_activo";
SELECT setval(pg_get_serial_sequence('menus','mns_id'), GREATEST((SELECT MAX("mns_id") FROM "menus"),1));
