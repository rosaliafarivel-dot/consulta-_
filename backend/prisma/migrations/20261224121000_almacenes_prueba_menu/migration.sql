-- Módulo «Almacenes Prueba», debajo de Almacenes. Al inicio solo lo ve el rol administrador;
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

  SELECT "mdl_id" INTO modulo FROM "modulos" WHERE "mdl_ruta" = '/almacenes-prueba' LIMIT 1;
  IF modulo IS NULL THEN
    INSERT INTO "modulos" ("mdl_nombre", "mdl_descripcion", "mdl_icono", "mdl_ruta", "mdl_orden", "mdl_color", "mdl_grupo", "mdl_activo")
    VALUES ('Almacenes Prueba', 'Productos por lote, movimientos, kardex, solicitudes con aprobaciones y vencidos', 'cube-outline', '/almacenes-prueba', 20, '#FF6F00', 'Administración', true)
    RETURNING "mdl_id" INTO modulo;

    INSERT INTO "modulo_rol" ("mdl_id", "rls_id")
    SELECT modulo, "rls_id" FROM "roles" WHERE "rls_codigo" = 'admin';

    INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden", "mns_activo")
    SELECT modulo, o.nombre, o.icono, '/almacenes-prueba/' || o.ruta, o.orden, true
    FROM (VALUES
      ('Inicio', 'home-outline', 'inicio', 1),
      ('Productos', 'cube-outline', 'productos', 2),
      ('Lotes y vencimientos', 'time-outline', 'lotes', 3),
      ('Movimientos', 'swap-horizontal-outline', 'movimientos', 4),
      ('Kardex', 'list-outline', 'kardex', 5),
      ('Solicitudes', 'document-text-outline', 'solicitudes', 6),
      ('Productos vencidos', 'alert-circle-outline', 'vencidos', 7),
      ('Reportes', 'bar-chart-outline', 'reportes', 8),
      ('Importar', 'cloud-upload-outline', 'importar', 9),
      ('Gestiones', 'calendar-outline', 'gestiones', 10),
      ('Funciones', 'people-outline', 'funciones', 11),
      ('Auditoría', 'shield-checkmark-outline', 'auditoria', 12)
    ) AS o(nombre, icono, ruta, orden);
  END IF;
END $$;
