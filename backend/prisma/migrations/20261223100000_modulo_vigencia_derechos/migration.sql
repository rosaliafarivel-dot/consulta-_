BEGIN;

DO $$
DECLARE
  modulo_afiliacion INTEGER;
  modulo_subsidios INTEGER;
  modulo_vigencia INTEGER;
  menu_id INTEGER;
  entrada RECORD;
BEGIN
  LOCK TABLE "modulos", "menus", "modulo_rol", "usuarios_modulos" IN SHARE ROW EXCLUSIVE MODE;

  SELECT "mdl_id" INTO modulo_afiliacion
  FROM "modulos"
  WHERE "mdl_ruta" = '/afiliacion'
  ORDER BY "mdl_id"
  LIMIT 1;

  IF modulo_afiliacion IS NULL THEN
    RAISE EXCEPTION 'No se encontró el módulo Afiliación para heredar sus accesos.';
  END IF;

  SELECT "mdl_id" INTO modulo_subsidios
  FROM "modulos"
  WHERE "mdl_ruta" = '/subsidios'
  ORDER BY "mdl_id"
  LIMIT 1;

  SELECT "mdl_id" INTO modulo_vigencia
  FROM "modulos"
  WHERE "mdl_ruta" = '/vigencia-derechos'
  ORDER BY "mdl_id"
  LIMIT 1;

  IF modulo_vigencia IS NULL THEN
    PERFORM setval(
      pg_get_serial_sequence('modulos', 'mdl_id'),
      GREATEST(
        COALESCE((SELECT MAX("mdl_id") FROM "modulos"), 1),
        COALESCE(pg_sequence_last_value(pg_get_serial_sequence('modulos', 'mdl_id')::regclass), 1)
      ),
      true
    );
    INSERT INTO "modulos" (
      "mdl_nombre", "mdl_descripcion", "mdl_icono", "mdl_ruta",
      "mdl_orden", "mdl_color", "mdl_grupo", "mdl_activo"
    )
    VALUES (
      'Vigencia de Derechos',
      'Consulta de derechos, incapacidades temporales e informes de afiliación',
      'shield-checkmark-outline',
      '/vigencia-derechos',
      2,
      '#F59E0B',
      'EMR',
      true
    )
    RETURNING "mdl_id" INTO modulo_vigencia;
  ELSE
    UPDATE "modulos"
    SET "mdl_nombre" = 'Vigencia de Derechos',
        "mdl_descripcion" = 'Consulta de derechos, incapacidades temporales e informes de afiliación',
        "mdl_icono" = 'shield-checkmark-outline',
        "mdl_orden" = 2,
        "mdl_color" = '#F59E0B',
        "mdl_grupo" = 'EMR',
        "mdl_activo" = true
    WHERE "mdl_id" = modulo_vigencia;
  END IF;

  INSERT INTO "modulo_rol" ("mdl_id", "rls_id")
  SELECT modulo_vigencia, "rls_id"
  FROM "modulo_rol"
  WHERE "mdl_id" = modulo_afiliacion OR "mdl_id" = modulo_subsidios
  ON CONFLICT DO NOTHING;

  INSERT INTO "usuarios_modulos" ("umo_usuario_id", "umo_modulo_id", "umo_permitido")
  SELECT "umo_usuario_id", modulo_vigencia, BOOL_OR("umo_permitido")
  FROM "usuarios_modulos"
  WHERE "umo_modulo_id" = modulo_afiliacion OR "umo_modulo_id" = modulo_subsidios
  GROUP BY "umo_usuario_id"
  HAVING BOOL_OR("umo_permitido") OR COUNT(DISTINCT "umo_modulo_id") = 2
  ON CONFLICT ("umo_usuario_id", "umo_modulo_id")
  DO UPDATE SET "umo_permitido" = EXCLUDED."umo_permitido";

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
      INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden", "mns_activo")
      VALUES (modulo_vigencia, entrada.nombre, entrada.icono, entrada.ruta, entrada.orden, true);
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

  UPDATE "menus"
  SET "mns_activo" = false
  WHERE ("mns_modulo_id" = modulo_afiliacion
      AND "mns_ruta" IN ('/afiliacion/verificar-derechos', '/afiliacion/reportes'))
     OR ("mns_modulo_id" IN (SELECT "mdl_id" FROM "modulos" WHERE "mdl_ruta" = '/subsidios')
      AND "mns_ruta" = '/subsidios/incapacidades');

  PERFORM setval(
    pg_get_serial_sequence('modulos', 'mdl_id'),
    GREATEST(
      COALESCE((SELECT MAX("mdl_id") FROM "modulos"), 1),
      COALESCE(pg_sequence_last_value(pg_get_serial_sequence('modulos', 'mdl_id')::regclass), 1)
    ),
    true
  );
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
