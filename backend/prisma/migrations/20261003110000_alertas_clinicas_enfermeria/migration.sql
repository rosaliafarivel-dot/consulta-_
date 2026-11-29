-- Nueva sección de alertas clínicas derivadas de los signos vitales existentes.
INSERT INTO "menus" ("mns_id", "mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_padre_id", "mns_orden", "mns_activo")
VALUES (2708, 27, 'Alertas clínicas', 'alert-circle-outline', '/enfermeria/alertas', NULL, 8, TRUE)
ON CONFLICT ("mns_id") DO UPDATE SET "mns_modulo_id" = EXCLUDED."mns_modulo_id", "mns_nombre" = EXCLUDED."mns_nombre", "mns_icono" = EXCLUDED."mns_icono", "mns_ruta" = EXCLUDED."mns_ruta", "mns_orden" = EXCLUDED."mns_orden", "mns_activo" = EXCLUDED."mns_activo";
SELECT setval(pg_get_serial_sequence('menus', 'mns_id'), GREATEST((SELECT MAX("mns_id") FROM "menus"), 1));
