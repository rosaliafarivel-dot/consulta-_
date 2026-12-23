BEGIN;

DO $$
DECLARE
  modulo_vigencia INTEGER;
  menu_id INTEGER;
  entrada RECORD;
BEGIN
  LOCK TABLE "modulos", "menus" IN SHARE ROW EXCLUSIVE MODE;

  SELECT "mdl_id" INTO modulo_vigencia
  FROM "modulos"
  WHERE "mdl_ruta" = '/vigencia-derechos'
  ORDER BY "mdl_id"
  LIMIT 1;

  IF modulo_vigencia IS NULL THEN
    RAISE EXCEPTION 'No se encontró el módulo de Vigencia de Derechos.';
  END IF;

  UPDATE "modulos"
  SET "mdl_nombre" = 'Vigencia de Derechos',
      "mdl_orden" = 6,
      "mdl_grupo" = 'EMR',
      "mdl_activo" = true
  WHERE "mdl_id" = modulo_vigencia;

  PERFORM setval(
    pg_get_serial_sequence('menus', 'mns_id'),
    GREATEST(
      COALESCE((SELECT MAX("mns_id") FROM "menus"), 1),
      COALESCE(pg_sequence_last_value(pg_get_serial_sequence('menus', 'mns_id')::regclass), 1)
    ),
    true
  );

  FOR entrada IN SELECT * FROM (VALUES
    ('Consulta', 'search-outline', '/vigencia-derechos', 1),
    ('Bajas médicas (CIT)', 'medkit-outline', '/vigencia-derechos/incapacidades', 2),
    ('Reportes', 'document-text-outline', '/vigencia-derechos/reportes', 3)
  ) AS opciones(nombre, icono, ruta, orden)
  LOOP
    SELECT "mns_id" INTO menu_id
    FROM "menus"
    WHERE "mns_modulo_id" = modulo_vigencia AND "mns_ruta" = entrada.ruta
    ORDER BY "mns_id"
    LIMIT 1;

    IF menu_id IS NULL THEN
      INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden", "mns_padre_id", "mns_activo")
      VALUES (modulo_vigencia, entrada.nombre, entrada.icono, entrada.ruta, entrada.orden, NULL, true);
    ELSE
      UPDATE "menus"
      SET "mns_nombre" = entrada.nombre,
          "mns_icono" = entrada.icono,
          "mns_orden" = entrada.orden,
          "mns_padre_id" = NULL,
          "mns_activo" = true
      WHERE "mns_id" = menu_id;
    END IF;
    menu_id := NULL;
  END LOOP;

  PERFORM setval(
    pg_get_serial_sequence('menus', 'mns_id'),
    GREATEST(
      COALESCE((SELECT MAX("mns_id") FROM "menus"), 1),
      COALESCE(pg_sequence_last_value(pg_get_serial_sequence('menus', 'mns_id')::regclass), 1)
    ),
    true
  );
END $$;

COMMIT;
