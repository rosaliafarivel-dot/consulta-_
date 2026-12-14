-- Registrar por ruta y código de rol, sin reutilizar identificadores de otros módulos.
DO $$
DECLARE
  modulo_cp integer;
  menu_cp integer;
  entrada record;
BEGIN
  LOCK TABLE modulos, menus IN SHARE ROW EXCLUSIVE MODE;
  SELECT mdl_id INTO modulo_cp FROM modulos WHERE mdl_ruta = '/control-personal';
  IF modulo_cp IS NULL THEN
    -- Las instalaciones históricas también cargan IDs explícitos.
    SELECT GREATEST(42, COALESCE(MAX(mdl_id), 0) + 1) INTO modulo_cp FROM modulos;
    INSERT INTO modulos(mdl_id, mdl_nombre, mdl_ruta, mdl_icono, mdl_grupo, mdl_orden)
    VALUES (modulo_cp, 'Recursos Humanos - Control de Personal', '/control-personal',
            'people-circle-outline', 'Administración', 91);
  END IF;

  INSERT INTO modulo_rol(mdl_id, rls_id)
  SELECT modulo_cp, rls_id FROM roles WHERE rls_codigo IN ('admin','rrhh')
  ON CONFLICT DO NOTHING;

  FOR entrada IN SELECT * FROM (VALUES
    ('Inicio', 'home', 'home-outline', 'GESTIÓN DE PERSONAL', 1),
    ('Personal', 'empleados', 'people-outline', 'GESTIÓN DE PERSONAL', 2),
    ('File y Contrataciones', 'file', 'folder-open-outline', 'GESTIÓN DE PERSONAL', 3),
    ('Contratos', 'contratos', 'document-text-outline', 'GESTIÓN DE PERSONAL', 4),
    ('Adendas y Modificatorios', 'adendas', 'document-attach-outline', 'GESTIÓN DE PERSONAL', 5),
    ('Vacaciones y Licencias', 'vacaciones', 'calendar-outline', 'VACACIONES Y PERMISOS', 6),
    ('Bajas Médicas (CIT)', 'bajas-medicas', 'medkit-outline', 'VACACIONES Y PERMISOS', 7),
    ('Usuarios del Sistema', 'usuarios', 'person-add-outline', 'CONFIGURACIÓN', 8),
    ('Auditoría', 'auditoria', 'shield-checkmark-outline', 'CONFIGURACIÓN', 9)
  ) AS items(nombre, ruta, icono, grupo, orden) LOOP
    SELECT mns_id INTO menu_cp FROM menus WHERE mns_modulo_id = modulo_cp
      AND mns_ruta = '/control-personal?ruta=' || entrada.ruta;
    IF menu_cp IS NULL THEN
      SELECT GREATEST(4109, COALESCE(MAX(mns_id), 0) + 1) INTO menu_cp FROM menus;
      INSERT INTO menus(mns_id, mns_modulo_id, mns_nombre, mns_ruta, mns_icono, mns_grupo, mns_orden)
      VALUES (menu_cp, modulo_cp, entrada.nombre, '/control-personal?ruta=' || entrada.ruta,
              entrada.icono, entrada.grupo, entrada.orden);
    END IF;
    INSERT INTO menu_rol(mns_id, rls_id)
    SELECT menu_cp, rls_id FROM roles WHERE rls_codigo IN ('admin','rrhh')
    ON CONFLICT DO NOTHING;
  END LOOP;

  PERFORM setval(pg_get_serial_sequence('modulos','mdl_id'),
    GREATEST(MAX(mdl_id), pg_sequence_last_value(pg_get_serial_sequence('modulos','mdl_id')::regclass)), true) FROM modulos;
  PERFORM setval(pg_get_serial_sequence('menus','mns_id'),
    GREATEST(MAX(mns_id), pg_sequence_last_value(pg_get_serial_sequence('menus','mns_id')::regclass)), true) FROM menus;
END $$;
