-- Registrar por ruta y código de rol, sin reutilizar identificadores de otros módulos.
DO $$
DECLARE
  modulo_id integer;
  menu_id integer;
  opcion record;
  operadores text[] := ARRAY['admin','encargado_inventario','auxiliar_inventario','supervisor_farmacia','farmaceutico'];
BEGIN
  LOCK TABLE modulos, menus IN SHARE ROW EXCLUSIVE MODE;
  SELECT mdl_id INTO modulo_id FROM modulos WHERE mdl_ruta = '/almacen-medicamentos';
  IF modulo_id IS NULL THEN
    SELECT GREATEST(41, COALESCE(MAX(mdl_id), 0) + 1) INTO modulo_id FROM modulos;
    INSERT INTO modulos (mdl_id, mdl_nombre, mdl_ruta, mdl_icono, mdl_grupo, mdl_orden, mdl_color, mdl_descripcion)
    VALUES (modulo_id, 'Almacén de Medicamentos', '/almacen-medicamentos', 'medkit-outline', 'Salud Pública', 15, '#0D9488', 'Inventario, movimientos y cierre mensual del almacén');
  END IF;

  INSERT INTO modulo_rol (mdl_id, rls_id)
    SELECT modulo_id, rls_id FROM roles
    WHERE rls_codigo = ANY(operadores) OR rls_codigo IN ('medico','enfermeria','jefatura_enfermeria')
    ON CONFLICT DO NOTHING;

  FOR opcion IN SELECT * FROM (VALUES
    (1, 'Inventario', 'cube-outline', '/almacen-medicamentos/inventario'),
    (2, 'Registrar Ingreso', 'arrow-down-circle-outline', '/almacen-medicamentos/ingresos'),
    (3, 'Registrar Salida', 'arrow-up-circle-outline', '/almacen-medicamentos/salidas'),
    (4, 'Reembolsos', 'receipt-outline', '/almacen-medicamentos/reembolsos'),
    (5, 'Kardex / Movimientos', 'swap-vertical-outline', '/almacen-medicamentos/kardex'),
    (6, 'Reportes', 'document-text-outline', '/almacen-medicamentos/reportes'),
    (7, 'Cierre y Resumen Mensual', 'lock-closed-outline', '/almacen-medicamentos/cierre-mensual')
  ) AS opciones(orden, nombre, icono, ruta)
  LOOP
    SELECT mns_id INTO menu_id FROM menus WHERE mns_modulo_id = modulo_id AND mns_ruta = opcion.ruta;
    IF menu_id IS NULL THEN
      SELECT GREATEST(4100 + opcion.orden, COALESCE(MAX(mns_id), 0) + 1) INTO menu_id FROM menus;
      INSERT INTO menus (mns_id, mns_modulo_id, mns_nombre, mns_icono, mns_ruta, mns_orden)
      VALUES (menu_id, modulo_id, opcion.nombre, opcion.icono, opcion.ruta, opcion.orden);
    END IF;
    IF opcion.orden IN (2, 3, 4) THEN
      INSERT INTO menu_rol (mns_id, rls_id)
        SELECT menu_id, rls_id FROM roles WHERE rls_codigo = ANY(operadores)
        ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;

  -- Mantener accesibles el registro y los movimientos propios de Enfermería.
  IF EXISTS (SELECT 1 FROM menus WHERE mns_ruta = '/enfermeria/almacen-medicamentos')
     AND NOT EXISTS (SELECT 1 FROM menus WHERE mns_ruta = '/enfermeria/almacen-enfermeria') THEN
    SELECT MAX(mns_id) + 1 INTO menu_id FROM menus;
    INSERT INTO menus (mns_id, mns_modulo_id, mns_nombre, mns_icono, mns_ruta, mns_orden, mns_grupo)
      SELECT menu_id, mns_modulo_id, 'Almacenes de Enfermería', 'file-tray-stacked-outline',
        '/enfermeria/almacen-enfermeria', mns_orden + 1, mns_grupo
      FROM menus WHERE mns_ruta = '/enfermeria/almacen-medicamentos' LIMIT 1;
    INSERT INTO menu_rol (mns_id, rls_id)
      SELECT menu_id, rls_id FROM roles WHERE rls_codigo IN ('admin','medico','enfermeria','jefatura_enfermeria');
  END IF;

  PERFORM setval(pg_get_serial_sequence('modulos','mdl_id'),
    GREATEST((SELECT MAX(mdl_id) FROM modulos), pg_sequence_last_value(pg_get_serial_sequence('modulos','mdl_id')::regclass)));
  PERFORM setval(pg_get_serial_sequence('menus','mns_id'),
    GREATEST((SELECT MAX(mns_id) FROM menus), pg_sequence_last_value(pg_get_serial_sequence('menus','mns_id')::regclass)));
END $$;
