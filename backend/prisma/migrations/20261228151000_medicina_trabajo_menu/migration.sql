-- Módulo «Medicina del Trabajo», debajo de Vigencia de Derechos. Al inicio solo lo ve el rol administrador;
-- las demás personas reciben acceso cuando se les asigna una función dentro del módulo.
DO $$
DECLARE
  modulo INTEGER;
BEGIN
  LOCK TABLE "modulos", "menus" IN SHARE ROW EXCLUSIVE MODE;
  PERFORM setval(pg_get_serial_sequence('modulos', 'mdl_id'),
    GREATEST((SELECT COALESCE(MAX("mdl_id"), 1) FROM "modulos"), COALESCE(pg_sequence_last_value(pg_get_serial_sequence('modulos', 'mdl_id')::regclass), 1)), true);
  PERFORM setval(pg_get_serial_sequence('menus', 'mns_id'),
    GREATEST((SELECT COALESCE(MAX("mns_id"), 1) FROM "menus"), COALESCE(pg_sequence_last_value(pg_get_serial_sequence('menus', 'mns_id')::regclass), 1)), true);

  SELECT "mdl_id" INTO modulo FROM "modulos" WHERE "mdl_ruta" = '/medicina-trabajo' LIMIT 1;
  IF modulo IS NULL THEN
    INSERT INTO "modulos" ("mdl_nombre", "mdl_descripcion", "mdl_icono", "mdl_ruta", "mdl_orden", "mdl_color", "mdl_grupo", "mdl_activo")
    VALUES ('Medicina del Trabajo', 'Exámenes preocupacionales con fichas, boletas y catálogos de INTEGRA', 'briefcase-outline', '/medicina-trabajo', 6, '#558B2F', 'EMR', true)
    RETURNING "mdl_id" INTO modulo;

    INSERT INTO "modulo_rol" ("mdl_id", "rls_id")
    SELECT modulo, "rls_id" FROM "roles" WHERE "rls_codigo" = 'admin';

    INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden", "mns_grupo", "mns_activo")
    SELECT modulo, o.nombre, o.icono, '/medicina-trabajo/' || o.ruta, o.orden, o.grupo, true
    FROM (VALUES
      ('Panel principal', 'home-outline', 'inicio', 10, NULL),
      ('Médicos', 'person-outline', 'medicos', 20, 'Catálogos'),
      ('Aux. Enfermería', 'heart-outline', 'enfermeria', 21, 'Catálogos'),
      ('Empresas', 'business-outline', 'empresas', 22, 'Catálogos'),
      ('Preocupacional', 'clipboard-outline', 'preocupacional', 40, 'Programaciones'),
      ('Usuarios', 'people-outline', 'usuarios', 80, 'Administración'),
      ('Configuración', 'settings-outline', 'configuracion', 81, 'Administración'),
      ('Auditoría', 'reader-outline', 'auditoria', 82, 'Administración')
    ) AS o(nombre, icono, ruta, orden, grupo);
  END IF;
END $$;
