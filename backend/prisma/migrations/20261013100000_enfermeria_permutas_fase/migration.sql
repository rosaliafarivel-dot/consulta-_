-- Permutas de turno y fase de los turnos de días alternados (hemodiálisis, endoscopia).
ALTER TABLE "enfermeria_puestos" ADD COLUMN IF NOT EXISTS "eps_fase" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "enfermeria_permutas" (
  "ept_id" SERIAL PRIMARY KEY,
  "ept_turno_a_id" INTEGER NOT NULL REFERENCES "enfermeria_rol_turnos"("ert_id") ON DELETE CASCADE ON UPDATE CASCADE,
  "ept_turno_b_id" INTEGER NOT NULL REFERENCES "enfermeria_rol_turnos"("ert_id") ON DELETE CASCADE ON UPDATE CASCADE,
  "ept_personal_a_id" INTEGER NOT NULL,
  "ept_personal_b_id" INTEGER NOT NULL,
  "ept_personal_a" TEXT NOT NULL,
  "ept_personal_b" TEXT NOT NULL,
  "ept_fecha_a" DATE NOT NULL,
  "ept_fecha_b" DATE NOT NULL,
  "ept_servicio_a" TEXT NOT NULL,
  "ept_servicio_b" TEXT NOT NULL,
  "ept_estado" TEXT NOT NULL DEFAULT 'pendiente',
  "ept_motivo" TEXT,
  "ept_respuesta" TEXT,
  "ept_solicitado_por" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "ept_resuelto_por" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "ept_resuelto_en" TIMESTAMP(3),
  "ept_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "enfermeria_permutas_estado_idx" ON "enfermeria_permutas"("ept_estado", "ept_creado_en");

INSERT INTO "menus" ("mns_id","mns_modulo_id","mns_nombre","mns_icono","mns_ruta","mns_padre_id","mns_orden","mns_activo") VALUES
(2717,27,'Permutas de turno','repeat-outline','/enfermeria/permutas',NULL,17,TRUE)
ON CONFLICT ("mns_id") DO UPDATE SET "mns_nombre"=EXCLUDED."mns_nombre","mns_icono"=EXCLUDED."mns_icono","mns_ruta"=EXCLUDED."mns_ruta","mns_orden"=EXCLUDED."mns_orden","mns_activo"=EXCLUDED."mns_activo";
