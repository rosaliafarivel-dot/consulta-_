BEGIN;

DO $$
DECLARE
  modulo_vigencia INTEGER;
BEGIN
  LOCK TABLE "modulos", "menus" IN SHARE ROW EXCLUSIVE MODE;

  SELECT "mdl_id" INTO modulo_vigencia
  FROM "modulos"
  WHERE "mdl_ruta" = '/vigencia-derechos'
  ORDER BY "mdl_id"
  LIMIT 1;

  IF modulo_vigencia IS NULL THEN
    RAISE EXCEPTION 'No se encontró el módulo Vigencia de Derechos.';
  END IF;

  UPDATE "menus"
  SET "mns_nombre" = 'Gestionar bajas',
      "mns_icono" = 'person-remove-outline',
      "mns_orden" = 5,
      "mns_padre_id" = NULL,
      "mns_activo" = true
  WHERE "mns_modulo_id" = modulo_vigencia
    AND "mns_ruta" = '/vigencia-derechos/bajas';

  IF NOT EXISTS (
    SELECT 1 FROM "menus"
    WHERE "mns_modulo_id" = modulo_vigencia AND "mns_ruta" = '/vigencia-derechos/bajas'
  ) THEN
    INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden", "mns_padre_id", "mns_activo")
    VALUES (modulo_vigencia, 'Gestionar bajas', 'person-remove-outline', '/vigencia-derechos/bajas', 5, NULL, true);
  END IF;
END $$;

COMMIT;
