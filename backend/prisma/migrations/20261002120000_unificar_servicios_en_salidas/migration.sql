-- El acceso separado a servicios desaparece del menú; sus registros y API se conservan.
UPDATE "menus"
SET "mns_activo" = FALSE
WHERE "mns_id" = 1804
  AND "mns_ruta" = '/vehiculos/ambulancias/servicios';
