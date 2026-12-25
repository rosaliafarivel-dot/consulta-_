-- Mismo orden y grupos que el menú del sistema original de Jhosue.
UPDATE "menus" AS m
SET "mns_nombre" = o.nombre, "mns_icono" = o.icono, "mns_orden" = o.orden, "mns_grupo" = o.grupo
FROM (VALUES
  ('inicio', 'Inicio', 'home-outline', 1, NULL),
  ('productos', 'Productos', 'grid-outline', 2, NULL),
  ('lotes', 'Lotes y vencimientos', 'time-outline', 3, NULL),
  ('movimientos', 'Movimientos', 'swap-horizontal-outline', 4, NULL),
  ('kardex', 'Kardex', 'list-outline', 5, NULL),
  ('reportes', 'Reportes', 'bar-chart-outline', 6, NULL),
  ('gestiones', 'Gestiones', 'calendar-outline', 7, NULL),
  ('solicitudes', 'Solicitudes', 'arrow-forward-outline', 8, NULL),
  ('vencidos', 'Productos vencidos', 'flag-outline', 9, NULL),
  ('auditoria', 'Auditoría', 'reader-outline', 10, NULL),
  ('importar', 'Importar', 'cloud-upload-outline', 11, 'Herramientas'),
  ('funciones', 'Usuarios', 'people-outline', 12, 'Herramientas')
) AS o(ruta, nombre, icono, orden, grupo)
WHERE m."mns_ruta" = '/almacenes-prueba/' || o.ruta;
