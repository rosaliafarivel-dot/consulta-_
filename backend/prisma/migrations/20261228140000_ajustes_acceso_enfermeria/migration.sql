BEGIN;

-- Enfermería conserva Fichaje/Signos vitales. Subsidios y Cotizaciones/Mora
-- pertenecen a los perfiles de Afiliación y no se muestran a este rol.
DELETE FROM "menu_rol" mr
USING "menus" m, "modulos" mdl, "roles" r
WHERE mr."mns_id" = m."mns_id"
  AND m."mns_modulo_id" = mdl."mdl_id"
  AND mr."rls_id" = r."rls_id"
  AND r."rls_codigo" = 'enfermeria'
  AND mdl."mdl_ruta" IN ('/subsidios', '/cotizaciones');

DELETE FROM "modulo_rol" mr
USING "modulos" mdl, "roles" r
WHERE mr."mdl_id" = mdl."mdl_id"
  AND mr."rls_id" = r."rls_id"
  AND r."rls_codigo" = 'enfermeria'
  AND mdl."mdl_ruta" IN ('/subsidios', '/cotizaciones');

COMMIT;
