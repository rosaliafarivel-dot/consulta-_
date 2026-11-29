ALTER TABLE "pacientes_internados"
  ADD COLUMN "ntr_asegurado" TEXT,
  ADD COLUMN "ntr_beneficiario" TEXT,
  ADD COLUMN "ntr_distrito" TEXT,
  ADD COLUMN "ntr_hora_ingreso" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "ntr_diagnostico_egreso" TEXT,
  ADD COLUMN "ntr_observaciones_cuaderno" TEXT;

ALTER TABLE "triaje"
  ADD COLUMN "trj_fecha_ingreso" TIMESTAMP(3);

ALTER TABLE "pacientes_observacion"
  ADD COLUMN "obs_fecha_ingreso" TIMESTAMP(3);

-- Los registros históricos quedan sin hora exacta; no se inventa una fecha.

INSERT INTO "menus" ("mns_id", "mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_padre_id", "mns_orden", "mns_activo") VALUES
  (2718, 27, 'Cuaderno de internación', 'book-outline', '/enfermeria/cuaderno-internacion', NULL, 18, TRUE),
  (2719, 27, 'Cuaderno de atención en Emergencia', 'medkit-outline', '/enfermeria/cuaderno-emergencias', NULL, 19, TRUE)
ON CONFLICT ("mns_id") DO UPDATE SET
  "mns_modulo_id" = EXCLUDED."mns_modulo_id",
  "mns_nombre" = EXCLUDED."mns_nombre",
  "mns_icono" = EXCLUDED."mns_icono",
  "mns_ruta" = EXCLUDED."mns_ruta",
  "mns_padre_id" = EXCLUDED."mns_padre_id",
  "mns_orden" = EXCLUDED."mns_orden",
  "mns_activo" = EXCLUDED."mns_activo";

INSERT INTO "menu_rol" ("mns_id", "rls_id") VALUES
  (2718, 1), (2718, 2), (2718, 3),
  (2719, 1), (2719, 2), (2719, 3)
ON CONFLICT ("mns_id", "rls_id") DO NOTHING;

SELECT setval(pg_get_serial_sequence('menus', 'mns_id'), GREATEST((SELECT MAX("mns_id") FROM "menus"), 1));
