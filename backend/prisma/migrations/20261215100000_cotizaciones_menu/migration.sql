DO $$
DECLARE
  modulo integer;
  entrada integer;
  opcion record;
  autorizados text[] := ARRAY['admin', 'cotizaciones', 'juridica'];
BEGIN
  LOCK TABLE modulos, menus IN SHARE ROW EXCLUSIVE MODE;
  SELECT mdl_id INTO modulo FROM modulos WHERE mdl_ruta = '/cotizaciones';
  IF modulo IS NULL THEN
    SELECT CASE WHEN EXISTS (SELECT 1 FROM modulos WHERE mdl_id = 45)
                THEN max(mdl_id) + 1 ELSE 45 END INTO modulo FROM modulos;
    INSERT INTO modulos (mdl_id, mdl_nombre, mdl_ruta, mdl_icono, mdl_grupo, mdl_orden, mdl_color, mdl_descripcion)
    VALUES (modulo, 'Cotizaciones y Mora', '/cotizaciones', 'cash-outline', 'EMR', 5, '#0F766E',
      'Planillas de aportes, reportes de mora, convenios de pago y gestión documental');
    PERFORM setval(pg_get_serial_sequence('modulos','mdl_id'), (SELECT max(mdl_id) FROM modulos));
  END IF;
  INSERT INTO modulo_rol (mdl_id, rls_id)
    SELECT modulo, rls_id FROM roles WHERE rls_codigo = ANY(autorizados) ON CONFLICT DO NOTHING;

  FOR opcion IN SELECT * FROM (VALUES
    (4501, 1, 'Planillas', 'document-text-outline', '/cotizaciones/planillas'),
    (4502, 2, 'Reportes generales', 'bar-chart-outline', '/cotizaciones/reportes-generales'),
    (4503, 3, 'Convenios', 'receipt-outline', '/cotizaciones/convenios')
  ) AS opciones(id, orden, nombre, icono, ruta) LOOP
    SELECT mns_id INTO entrada FROM menus WHERE mns_modulo_id = modulo AND mns_ruta = opcion.ruta;
    IF entrada IS NULL THEN
      SELECT CASE WHEN EXISTS (SELECT 1 FROM menus WHERE mns_id = opcion.id)
                  THEN max(mns_id) + 1 ELSE opcion.id END INTO entrada FROM menus;
      INSERT INTO menus (mns_id, mns_modulo_id, mns_nombre, mns_icono, mns_ruta, mns_orden)
      VALUES (entrada, modulo, opcion.nombre, opcion.icono, opcion.ruta, opcion.orden);
      PERFORM setval(pg_get_serial_sequence('menus','mns_id'), (SELECT max(mns_id) FROM menus));
    END IF;
    INSERT INTO menu_rol (mns_id, rls_id)
      SELECT entrada, rls_id FROM roles WHERE rls_codigo = ANY(autorizados) ON CONFLICT DO NOTHING;
  END LOOP;
END $$;
