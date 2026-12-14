-- Conservar los permisos y las referencias históricas al módulo anterior.
DO $$
DECLARE
  rrhh_id integer;
  entrada_id integer;
BEGIN
  LOCK TABLE modulos, menus IN SHARE ROW EXCLUSIVE MODE;
  SELECT mdl_id INTO STRICT rrhh_id FROM modulos WHERE mdl_ruta = '/rrhh';
  UPDATE modulos SET mdl_activo = false WHERE mdl_ruta = '/control-personal';
  UPDATE menus SET mns_activo = false
    WHERE mns_modulo_id IN (SELECT mdl_id FROM modulos WHERE mdl_ruta = '/control-personal')
      AND mns_ruta LIKE '/control-personal?%';

  SELECT mns_id INTO entrada_id FROM menus WHERE mns_modulo_id = rrhh_id
    AND mns_ruta = '/rrhh/control-personal';
  IF entrada_id IS NULL THEN
    INSERT INTO menus(mns_modulo_id, mns_nombre, mns_ruta, mns_icono, mns_grupo, mns_orden)
    VALUES (rrhh_id, 'Control de personal', '/rrhh/control-personal',
            'people-circle-outline', 'PERSONAL', 3)
    RETURNING mns_id INTO entrada_id;
  END IF;
  INSERT INTO menu_rol(mns_id, rls_id)
    SELECT entrada_id, rls_id FROM roles WHERE rls_codigo IN ('admin','rrhh')
    ON CONFLICT DO NOTHING;
END $$;
