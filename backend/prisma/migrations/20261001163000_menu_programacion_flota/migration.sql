-- Lleva el acceso visible desde programación de ambulancias al calendario común.
UPDATE "menus"
SET "mns_nombre" = 'Programación de Flota',
    "mns_ruta" = '/vehiculos/programacion'
WHERE "mns_ruta" = '/vehiculos/ambulancias/programacion';
