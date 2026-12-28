BEGIN;

DO $$
DECLARE
  modulo_vigencia INTEGER;
  rol_admin INTEGER;
  menu_consulta INTEGER;
  menu_historial INTEGER;
BEGIN
  LOCK TABLE "modulos", "menus", "menu_rol" IN SHARE ROW EXCLUSIVE MODE;

  SELECT "mdl_id" INTO modulo_vigencia
  FROM "modulos"
  WHERE "mdl_ruta" = '/vigencia-derechos'
  ORDER BY "mdl_id"
  LIMIT 1;

  IF modulo_vigencia IS NULL THEN
    RAISE EXCEPTION 'No se encontró el módulo Vigencia de Derechos.';
  END IF;

  UPDATE "menus"
  SET "mns_nombre" = 'Consulta',
      "mns_icono" = 'search-outline',
      "mns_ruta" = '/vigencia-derechos/consulta',
      "mns_orden" = 1,
      "mns_padre_id" = NULL,
      "mns_activo" = true
  WHERE "mns_modulo_id" = modulo_vigencia
    AND "mns_ruta" IN ('/vigencia-derechos', '/vigencia-derechos/consulta');

  IF NOT EXISTS (
    SELECT 1 FROM "menus"
    WHERE "mns_modulo_id" = modulo_vigencia AND "mns_ruta" = '/vigencia-derechos/consulta'
  ) THEN
    INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden", "mns_padre_id", "mns_activo")
    VALUES (modulo_vigencia, 'Consulta', 'search-outline', '/vigencia-derechos/consulta', 1, NULL, true);
  END IF;

  UPDATE "menus"
  SET "mns_nombre" = 'Bajas médicas (CIT)', "mns_orden" = 2, "mns_activo" = true
  WHERE "mns_modulo_id" = modulo_vigencia AND "mns_ruta" = '/vigencia-derechos/incapacidades';

  UPDATE "menus"
  SET "mns_nombre" = 'Reportes', "mns_orden" = 3, "mns_activo" = true
  WHERE "mns_modulo_id" = modulo_vigencia AND "mns_ruta" = '/vigencia-derechos/reportes';

  SELECT "rls_id" INTO rol_admin FROM "roles" WHERE "rls_codigo" = 'admin' ORDER BY "rls_id" LIMIT 1;

  SELECT "mns_id" INTO menu_historial
  FROM "menus"
  WHERE "mns_modulo_id" = modulo_vigencia AND "mns_ruta" = '/vigencia-derechos/historial-de-actividad'
  ORDER BY "mns_id"
  LIMIT 1;

  IF menu_historial IS NULL THEN
    INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden", "mns_padre_id", "mns_activo")
    VALUES (modulo_vigencia, 'Historial de actividad', 'time-outline', '/vigencia-derechos/historial-de-actividad', 4, NULL, true)
    RETURNING "mns_id" INTO menu_historial;
  ELSE
    UPDATE "menus"
    SET "mns_nombre" = 'Historial de actividad',
        "mns_icono" = 'time-outline',
        "mns_orden" = 4,
        "mns_padre_id" = NULL,
        "mns_activo" = true
    WHERE "mns_id" = menu_historial;
  END IF;

  IF rol_admin IS NOT NULL THEN
    INSERT INTO "menu_rol" ("mns_id", "rls_id")
    VALUES (menu_historial, rol_admin)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

COMMIT;
