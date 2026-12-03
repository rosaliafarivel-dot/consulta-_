CREATE TABLE "reingresos_laborales" (
  "rla_id" SERIAL PRIMARY KEY,
  "sede_establecimiento_id" INTEGER NOT NULL REFERENCES "establecimientos" ("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "rla_certificado_id" INTEGER NOT NULL REFERENCES "certificados_incapacidad" ("cit_id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "rla_fecha_reingreso" DATE NOT NULL,
  "rla_observacion" TEXT,
  "rla_usuario_id" INTEGER NOT NULL,
  "rla_usuario" TEXT NOT NULL,
  "rla_registrado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX "reingresos_laborales_rla_certificado_id_key"
  ON "reingresos_laborales" ("rla_certificado_id");
CREATE INDEX "reingresos_laborales_sede_fecha_idx"
  ON "reingresos_laborales" ("sede_establecimiento_id", "rla_fecha_reingreso");

DO $$
DECLARE
  modulo_subsidios INTEGER;
  menu_incapacidades INTEGER;
  menu_reingreso INTEGER;
BEGIN
  SELECT "mdl_id" INTO modulo_subsidios FROM "modulos" WHERE "mdl_ruta" = '/subsidios' ORDER BY "mdl_id" LIMIT 1;
  IF modulo_subsidios IS NULL THEN RETURN; END IF;

  SELECT "mns_id" INTO menu_reingreso FROM "menus"
    WHERE "mns_modulo_id" = modulo_subsidios AND "mns_ruta" = '/subsidios/reingreso'
    ORDER BY "mns_id" LIMIT 1;

  IF menu_reingreso IS NULL THEN
    IF NOT EXISTS (SELECT 1 FROM "menus" WHERE "mns_id" = 3505) THEN
      INSERT INTO "menus" ("mns_id", "mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden")
      VALUES (3505, modulo_subsidios, 'Reingreso', 'return-up-back-outline', '/subsidios/reingreso', 3)
      RETURNING "mns_id" INTO menu_reingreso;
    ELSE
      PERFORM setval(pg_get_serial_sequence('menus', 'mns_id'), GREATEST((SELECT MAX("mns_id") FROM "menus"), 1));
      INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden")
      VALUES (modulo_subsidios, 'Reingreso', 'return-up-back-outline', '/subsidios/reingreso', 3)
      RETURNING "mns_id" INTO menu_reingreso;
    END IF;

    SELECT "mns_id" INTO menu_incapacidades FROM "menus"
      WHERE "mns_modulo_id" = modulo_subsidios AND "mns_ruta" = '/subsidios/incapacidades' AND "mns_activo"
      ORDER BY "mns_id" LIMIT 1;
    INSERT INTO "menu_rol" ("mns_id", "rls_id")
      SELECT menu_reingreso, "rls_id" FROM "menu_rol" WHERE "mns_id" = menu_incapacidades
      ON CONFLICT DO NOTHING;
  END IF;

  UPDATE "menus" SET "mns_orden" = 3 WHERE "mns_id" = menu_reingreso;
  UPDATE "menus" SET "mns_orden" = 4 WHERE "mns_modulo_id" = modulo_subsidios AND "mns_ruta" = '/subsidios/reconocimientos';
  UPDATE "menus" SET "mns_orden" = 5 WHERE "mns_modulo_id" = modulo_subsidios AND "mns_ruta" = '/subsidios/lotes';
  PERFORM setval(pg_get_serial_sequence('menus', 'mns_id'), GREATEST((SELECT MAX("mns_id") FROM "menus"), 1));
END $$;
