-- Nuevas funcionalidades de enfermería. Se enlazan con Personas, Usuarios y
-- prescripciones de INTEGRA; no se crean padrones ni catálogos paralelos.
CREATE TABLE "enfermeria_notas" (
  "nen_id" SERIAL NOT NULL,
  "nen_persona_id" INTEGER NOT NULL,
  "nen_usuario_id" INTEGER,
  "nen_tipo" TEXT NOT NULL DEFAULT 'evolucion',
  "nen_contenido" TEXT NOT NULL,
  "nen_turno" TEXT,
  "nen_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "nen_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "enfermeria_notas_pkey" PRIMARY KEY ("nen_id")
);
CREATE INDEX "enfermeria_notas_persona_creado_idx" ON "enfermeria_notas"("nen_persona_id", "nen_creado_en");
ALTER TABLE "enfermeria_notas" ADD CONSTRAINT "enfermeria_notas_persona_fkey" FOREIGN KEY ("nen_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "enfermeria_notas" ADD CONSTRAINT "enfermeria_notas_usuario_fkey" FOREIGN KEY ("nen_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "enfermeria_planes_cuidado" (
  "plc_id" SERIAL NOT NULL,
  "plc_persona_id" INTEGER NOT NULL,
  "plc_diagnostico" TEXT NOT NULL,
  "plc_factores" TEXT,
  "plc_resultados_noc" JSONB NOT NULL DEFAULT '[]',
  "plc_intervenciones_nic" JSONB NOT NULL DEFAULT '[]',
  "plc_evaluacion" TEXT,
  "plc_estado" TEXT NOT NULL DEFAULT 'activo',
  "plc_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "plc_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "enfermeria_planes_cuidado_pkey" PRIMARY KEY ("plc_id")
);
CREATE INDEX "enfermeria_planes_cuidado_persona_estado_idx" ON "enfermeria_planes_cuidado"("plc_persona_id", "plc_estado");
ALTER TABLE "enfermeria_planes_cuidado" ADD CONSTRAINT "enfermeria_planes_persona_fkey" FOREIGN KEY ("plc_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "enfermeria_balance_hidrico" (
  "bhi_id" SERIAL NOT NULL,
  "bhi_persona_id" INTEGER NOT NULL,
  "bhi_usuario_id" INTEGER,
  "bhi_tipo" TEXT NOT NULL,
  "bhi_via" TEXT,
  "bhi_volumen_ml" DOUBLE PRECISION NOT NULL,
  "bhi_observacion" TEXT,
  "bhi_registrado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "enfermeria_balance_hidrico_pkey" PRIMARY KEY ("bhi_id")
);
CREATE INDEX "enfermeria_balance_hidrico_persona_registrado_idx" ON "enfermeria_balance_hidrico"("bhi_persona_id", "bhi_registrado_en");
ALTER TABLE "enfermeria_balance_hidrico" ADD CONSTRAINT "enfermeria_balance_persona_fkey" FOREIGN KEY ("bhi_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "enfermeria_balance_hidrico" ADD CONSTRAINT "enfermeria_balance_usuario_fkey" FOREIGN KEY ("bhi_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "enfermeria_valoraciones" (
  "ven_id" SERIAL NOT NULL,
  "ven_persona_id" INTEGER NOT NULL,
  "ven_usuario_id" INTEGER,
  "ven_escala" TEXT NOT NULL,
  "ven_respuestas" JSONB NOT NULL DEFAULT '{}',
  "ven_puntaje" DOUBLE PRECISION,
  "ven_nivel" TEXT,
  "ven_observacion" TEXT,
  "ven_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "enfermeria_valoraciones_pkey" PRIMARY KEY ("ven_id")
);
CREATE INDEX "enfermeria_valoraciones_persona_creado_idx" ON "enfermeria_valoraciones"("ven_persona_id", "ven_creado_en");
ALTER TABLE "enfermeria_valoraciones" ADD CONSTRAINT "enfermeria_valoraciones_persona_fkey" FOREIGN KEY ("ven_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "enfermeria_valoraciones" ADD CONSTRAINT "enfermeria_valoraciones_usuario_fkey" FOREIGN KEY ("ven_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "enfermeria_administraciones" (
  "adm_id" SERIAL NOT NULL,
  "adm_persona_id" INTEGER NOT NULL,
  "adm_item_prescripcion_id" INTEGER NOT NULL,
  "adm_usuario_id" INTEGER,
  "adm_programada_para" TIMESTAMP(3),
  "adm_administrada_en" TIMESTAMP(3),
  "adm_estado" TEXT NOT NULL DEFAULT 'pendiente',
  "adm_lote" TEXT,
  "adm_observacion" TEXT,
  "adm_verificacion" JSONB NOT NULL DEFAULT '{}',
  "adm_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "enfermeria_administraciones_pkey" PRIMARY KEY ("adm_id")
);
CREATE INDEX "enfermeria_administraciones_persona_programada_idx" ON "enfermeria_administraciones"("adm_persona_id", "adm_programada_para");
CREATE INDEX "enfermeria_administraciones_item_estado_idx" ON "enfermeria_administraciones"("adm_item_prescripcion_id", "adm_estado");
ALTER TABLE "enfermeria_administraciones" ADD CONSTRAINT "enfermeria_administraciones_persona_fkey" FOREIGN KEY ("adm_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "enfermeria_administraciones" ADD CONSTRAINT "enfermeria_administraciones_item_fkey" FOREIGN KEY ("adm_item_prescripcion_id") REFERENCES "prescripcion_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "enfermeria_administraciones" ADD CONSTRAINT "enfermeria_administraciones_usuario_fkey" FOREIGN KEY ("adm_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "enfermeria_asignaciones_turno" (
  "ate_id" SERIAL NOT NULL,
  "ate_usuario_id" INTEGER NOT NULL,
  "ate_fecha" DATE NOT NULL,
  "ate_turno" TEXT NOT NULL,
  "ate_area" TEXT,
  "ate_observacion" TEXT,
  "ate_estado" TEXT NOT NULL DEFAULT 'programado',
  CONSTRAINT "enfermeria_asignaciones_turno_pkey" PRIMARY KEY ("ate_id")
);
CREATE UNIQUE INDEX "enfermeria_asignaciones_turno_usuario_fecha_turno_key" ON "enfermeria_asignaciones_turno"("ate_usuario_id", "ate_fecha", "ate_turno");
CREATE INDEX "enfermeria_asignaciones_turno_fecha_turno_idx" ON "enfermeria_asignaciones_turno"("ate_fecha", "ate_turno");
ALTER TABLE "enfermeria_asignaciones_turno" ADD CONSTRAINT "enfermeria_asignaciones_turno_usuario_fkey" FOREIGN KEY ("ate_usuario_id") REFERENCES "usuarios"("srs_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Módulo y sus menús para que aparezca en el grupo Salud Pública.
INSERT INTO "modulos" ("mdl_id", "mdl_nombre", "mdl_descripcion", "mdl_icono", "mdl_ruta", "mdl_orden", "mdl_color", "mdl_grupo", "mdl_activo")
VALUES (27, 'Enfermería', 'Cuidados, seguimiento clínico, balances y administración de medicamentos', 'heart-circle-outline', '/enfermeria', 13, '#00897B', 'Salud Pública', TRUE)
ON CONFLICT ("mdl_id") DO UPDATE SET "mdl_nombre" = EXCLUDED."mdl_nombre", "mdl_descripcion" = EXCLUDED."mdl_descripcion", "mdl_icono" = EXCLUDED."mdl_icono", "mdl_ruta" = EXCLUDED."mdl_ruta", "mdl_orden" = EXCLUDED."mdl_orden", "mdl_color" = EXCLUDED."mdl_color", "mdl_grupo" = EXCLUDED."mdl_grupo", "mdl_activo" = EXCLUDED."mdl_activo";
INSERT INTO "modulo_rol" ("mdl_id", "rls_id") VALUES (27, 1), (27, 2), (27, 3) ON CONFLICT DO NOTHING;
INSERT INTO "menus" ("mns_id", "mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_padre_id", "mns_orden", "mns_activo") VALUES
(2701,27,'Notas de enfermería','document-text-outline','/enfermeria/notas',NULL,1,TRUE),
(2702,27,'Planes de cuidados','clipboard-outline','/enfermeria/cuidados',NULL,2,TRUE),
(2703,27,'Signos vitales','pulse-outline','/enfermeria/signos-vitales',NULL,3,TRUE),
(2704,27,'Balance hídrico','water-outline','/enfermeria/balance',NULL,4,TRUE),
(2705,27,'Valoraciones','list-outline','/enfermeria/valoraciones',NULL,5,TRUE),
(2706,27,'Administración de medicamentos','medkit-outline','/enfermeria/medicacion',NULL,6,TRUE),
(2707,27,'Turnos','calendar-outline','/enfermeria/turnos',NULL,7,TRUE)
ON CONFLICT ("mns_id") DO UPDATE SET "mns_modulo_id" = EXCLUDED."mns_modulo_id", "mns_nombre" = EXCLUDED."mns_nombre", "mns_icono" = EXCLUDED."mns_icono", "mns_ruta" = EXCLUDED."mns_ruta", "mns_orden" = EXCLUDED."mns_orden", "mns_activo" = EXCLUDED."mns_activo";
SELECT setval(pg_get_serial_sequence('modulos', 'mdl_id'), GREATEST((SELECT MAX("mdl_id") FROM "modulos"), 1));
SELECT setval(pg_get_serial_sequence('menus', 'mns_id'), GREATEST((SELECT MAX("mns_id") FROM "menus"), 1));
