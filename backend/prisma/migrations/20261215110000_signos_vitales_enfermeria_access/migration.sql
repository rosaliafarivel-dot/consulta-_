BEGIN;

-- Enfermería usa Fichaje para consultar la cola y guardar signos vitales.
-- Se busca por rutas y código de rol para no depender de IDs locales.
INSERT INTO modulo_rol (mdl_id, rls_id)
SELECT m.mdl_id, r.rls_id
FROM modulos m
CROSS JOIN roles r
WHERE m.mdl_ruta = '/fichaje'
  AND r.rls_codigo = 'enfermeria'
ON CONFLICT (mdl_id, rls_id) DO NOTHING;

INSERT INTO menu_rol (mns_id, rls_id)
SELECT m.mns_id, r.rls_id
FROM menus m
CROSS JOIN roles r
WHERE m.mns_ruta = '/fichaje/signos-vitales'
  AND r.rls_codigo = 'enfermeria'
ON CONFLICT (mns_id, rls_id) DO NOTHING;

COMMIT;
