-- =============================================================================
-- Registra el módulo "Recursos Humanos - Control de Personal" en integranet
-- y sus 9 submenús en el panel lateral izquierdo (idempotente).
-- No modifica ningún otro módulo ni tabla existente.
-- =============================================================================

INSERT INTO modulos (mdl_id, mdl_nombre, mdl_ruta, mdl_icono, mdl_grupo, mdl_orden)
VALUES (42, 'Recursos Humanos - Control de Personal', '/control-personal', 'people-circle-outline', 'ADMINISTRACIÓN', 91)
ON CONFLICT (mdl_id) DO UPDATE SET
  mdl_nombre = EXCLUDED.mdl_nombre,
  mdl_ruta = EXCLUDED.mdl_ruta,
  mdl_icono = EXCLUDED.mdl_icono,
  mdl_grupo = EXCLUDED.mdl_grupo,
  mdl_orden = EXCLUDED.mdl_orden;

INSERT INTO modulo_rol (mdl_id, rls_id)
VALUES (42, 1), (42, 28)
ON CONFLICT (mdl_id, rls_id) DO NOTHING;

-- Submenús (elimina y vuelve a crear solo los de mns_modulo_id = 42 para evitar duplicados)
DELETE FROM menu_rol WHERE mns_id IN (SELECT mns_id FROM menus WHERE mns_modulo_id = 42);
DELETE FROM menus WHERE mns_modulo_id = 42;

INSERT INTO menus (mns_id, mns_modulo_id, mns_nombre, mns_ruta, mns_icono, mns_grupo, mns_orden) VALUES
  (4109, 42, 'Inicio',                   '/control-personal?ruta=home',          'home-outline',             'GESTIÓN DE PERSONAL',   1),
  (4110, 42, 'Personal',                 '/control-personal?ruta=empleados',     'people-outline',           'GESTIÓN DE PERSONAL',   2),
  (4111, 42, 'File y Contrataciones',    '/control-personal?ruta=file',          'folder-open-outline',      'GESTIÓN DE PERSONAL',   3),
  (4112, 42, 'Contratos',                '/control-personal?ruta=contratos',     'document-text-outline',    'GESTIÓN DE PERSONAL',   4),
  (4113, 42, 'Adendas y Modificatorios', '/control-personal?ruta=adendas',       'document-attach-outline',  'GESTIÓN DE PERSONAL',   5),
  (4114, 42, 'Vacaciones y Licencias',   '/control-personal?ruta=vacaciones',    'calendar-outline',         'VACACIONES Y PERMISOS', 6),
  (4115, 42, 'Bajas Médicas (CIT)',      '/control-personal?ruta=bajas-medicas', 'medkit-outline',           'VACACIONES Y PERMISOS', 7),
  (4116, 42, 'Usuarios del Sistema',     '/control-personal?ruta=usuarios',      'person-add-outline',       'CONFIGURACIÓN',         8),
  (4117, 42, 'Auditoría',                '/control-personal?ruta=auditoria',     'shield-checkmark-outline', 'CONFIGURACIÓN',         9);

INSERT INTO menu_rol (mns_id, rls_id)
SELECT m.mns_id, r.rls_id
FROM menus m
CROSS JOIN (VALUES (1), (28)) AS r(rls_id)
WHERE m.mns_modulo_id = 42
ON CONFLICT (mns_id, rls_id) DO NOTHING;
