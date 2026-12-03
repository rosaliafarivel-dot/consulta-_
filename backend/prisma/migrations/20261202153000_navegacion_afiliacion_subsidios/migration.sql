DO $$
DECLARE
  afiliacion_id INTEGER;
  subsidios_id INTEGER;
  modulo_destino INTEGER;
  menu_id INTEGER;
  entrada RECORD;
BEGIN
  SELECT "mdl_id" INTO afiliacion_id FROM "modulos" WHERE "mdl_ruta" = '/afiliacion' ORDER BY "mdl_id" LIMIT 1;
  SELECT "mdl_id" INTO subsidios_id FROM "modulos" WHERE "mdl_ruta" = '/subsidios' ORDER BY "mdl_id" LIMIT 1;

  IF subsidios_id IS NULL THEN
    IF NOT EXISTS (SELECT 1 FROM "modulos" WHERE "mdl_id" = 35) THEN
      INSERT INTO "modulos" ("mdl_id", "mdl_nombre", "mdl_descripcion", "mdl_icono", "mdl_ruta", "mdl_orden", "mdl_color", "mdl_grupo")
      VALUES (35, 'Subsidios', 'Formularios, incapacidades y reconocimientos de subsidios', 'medkit-outline', '/subsidios', 24, '#0284C7', 'ADMINISTRACIÓN')
      RETURNING "mdl_id" INTO subsidios_id;
    ELSE
      PERFORM setval(pg_get_serial_sequence('modulos', 'mdl_id'), GREATEST((SELECT MAX("mdl_id") FROM "modulos"), 1));
      INSERT INTO "modulos" ("mdl_nombre", "mdl_descripcion", "mdl_icono", "mdl_ruta", "mdl_orden", "mdl_color", "mdl_grupo")
      VALUES ('Subsidios', 'Formularios, incapacidades y reconocimientos de subsidios', 'medkit-outline', '/subsidios', 24, '#0284C7', 'ADMINISTRACIÓN')
      RETURNING "mdl_id" INTO subsidios_id;
    END IF;
    INSERT INTO "modulo_rol" ("mdl_id", "rls_id")
      SELECT subsidios_id, "rls_id" FROM "modulo_rol" WHERE "mdl_id" = afiliacion_id
      ON CONFLICT DO NOTHING;
    INSERT INTO "usuarios_modulos" ("umo_usuario_id", "umo_modulo_id", "umo_permitido")
      SELECT "umo_usuario_id", subsidios_id, "umo_permitido" FROM "usuarios_modulos" WHERE "umo_modulo_id" = afiliacion_id
      ON CONFLICT DO NOTHING;
  END IF;

  FOR entrada IN SELECT * FROM (VALUES
    (203, false, 'Empresas', 'business-outline', '/afiliacion/empresas', NULL, 1),
    (201, false, 'Titulares', 'person-outline', '/afiliacion/titulares', '/afiliacion/personas', 2),
    (202, false, 'Beneficiarios', 'people-circle-outline', '/afiliacion/beneficiarios', '/afiliacion/relaciones', 3),
    (204, false, 'Vigencia de Derechos', 'shield-checkmark-outline', '/afiliacion/verificar-derechos', NULL, 4),
    (206, false, 'Carnets', 'card-outline', '/afiliacion/carnets', NULL, 5),
    (207, false, 'Bajas', 'person-remove-outline', '/afiliacion/bajas', NULL, 6),
    (209, false, 'Kardex de afiliados', 'file-tray-full-outline', '/afiliacion/kardex', NULL, 7),
    (210, false, 'Reportes', 'document-text-outline', '/afiliacion/reportes', NULL, 8),
    (3501, true, 'Formularios', 'document-text-outline', '/subsidios/formularios', '/afiliacion/subsidios', 1),
    (3502, true, 'Incapacidades temporales', 'medkit-outline', '/subsidios/incapacidades', '/afiliacion/incapacidades', 2),
    (3503, true, 'Reconocimientos', 'receipt-outline', '/subsidios/reconocimientos', NULL, 3),
    (3504, true, 'Lotes de desvinculación', 'layers-outline', '/subsidios/lotes', NULL, 4)
  ) AS v(id, subsidios, nombre, icono, ruta, anterior, orden)
  LOOP
    modulo_destino := CASE WHEN entrada.subsidios THEN subsidios_id ELSE afiliacion_id END;
    CONTINUE WHEN modulo_destino IS NULL;
    SELECT "mns_id" INTO menu_id FROM "menus"
    WHERE ("mns_modulo_id" = modulo_destino AND "mns_ruta" = entrada.ruta)
       OR ("mns_modulo_id" = afiliacion_id AND "mns_ruta" = entrada.anterior)
    ORDER BY ("mns_ruta" = entrada.ruta) DESC, "mns_id"
    LIMIT 1;

    IF menu_id IS NOT NULL THEN
      UPDATE "menus"
      SET "mns_modulo_id" = modulo_destino, "mns_nombre" = entrada.nombre, "mns_icono" = entrada.icono,
          "mns_ruta" = entrada.ruta, "mns_orden" = entrada.orden, "mns_padre_id" = NULL, "mns_activo" = true
      WHERE "mns_id" = menu_id;
      UPDATE "menus" SET "mns_activo" = false
      WHERE "mns_id" <> menu_id AND (
        ("mns_modulo_id" = modulo_destino AND "mns_ruta" = entrada.ruta)
        OR ("mns_modulo_id" = afiliacion_id AND "mns_ruta" = entrada.anterior)
      );
    ELSIF NOT EXISTS (SELECT 1 FROM "menus" WHERE "mns_id" = entrada.id) THEN
      INSERT INTO "menus" ("mns_id", "mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden")
      VALUES (entrada.id, modulo_destino, entrada.nombre, entrada.icono, entrada.ruta, entrada.orden);
    ELSE
      PERFORM setval(pg_get_serial_sequence('menus', 'mns_id'), GREATEST((SELECT MAX("mns_id") FROM "menus"), 1));
      INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden")
      VALUES (modulo_destino, entrada.nombre, entrada.icono, entrada.ruta, entrada.orden);
    END IF;
  END LOOP;
  UPDATE "menus" SET "mns_activo" = false WHERE "mns_modulo_id" = afiliacion_id
    AND "mns_ruta" IN ('/afiliacion/saneamiento', '/afiliacion/padron-legado');

  PERFORM setval(pg_get_serial_sequence('modulos', 'mdl_id'), GREATEST((SELECT MAX("mdl_id") FROM "modulos"), 1));
  PERFORM setval(pg_get_serial_sequence('menus', 'mns_id'), GREATEST((SELECT MAX("mns_id") FROM "menus"), 1));
END $$;
