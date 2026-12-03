DO $$
DECLARE
  modulo_afiliacion INTEGER;
BEGIN
  SELECT "mdl_id" INTO modulo_afiliacion FROM "modulos" WHERE "mdl_ruta" = '/afiliacion' ORDER BY "mdl_id" LIMIT 1;
  IF modulo_afiliacion IS NULL THEN RETURN; END IF;
  UPDATE "menus"
    SET "mns_nombre" = 'Padrón de personas', "mns_icono" = 'people-outline', "mns_orden" = 9, "mns_activo" = true
    WHERE "mns_modulo_id" = modulo_afiliacion AND "mns_ruta" = '/afiliacion/personas';
  IF NOT FOUND AND NOT EXISTS (SELECT 1 FROM "menus" WHERE "mns_id" = 211) THEN
    INSERT INTO "menus" ("mns_id", "mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden")
    VALUES (211, modulo_afiliacion, 'Padrón de personas', 'people-outline', '/afiliacion/personas', 9);
  ELSIF NOT FOUND THEN
    PERFORM setval(pg_get_serial_sequence('menus', 'mns_id'), GREATEST((SELECT COALESCE(MAX("mns_id"), 1) FROM "menus"), 1));
    INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden")
    VALUES (modulo_afiliacion, 'Padrón de personas', 'people-outline', '/afiliacion/personas', 9);
  END IF;
END $$;
