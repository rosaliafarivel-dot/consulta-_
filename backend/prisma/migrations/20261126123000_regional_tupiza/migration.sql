-- Incorporar la regional independiente sin modificar los establecimientos existentes.
INSERT INTO "establecimientos" (
  "stb_nombre", "stb_tipo", "stb_departamento", "stb_ciudad", "stb_direccion",
  "stb_telefono", "stb_nivel", "stb_ente_gestor", "stb_estado"
)
SELECT 'Regional Tupiza - Caja de Salud de Caminos y R.A.', 'regional', 'Potosí', 'Tupiza',
       '', '', '', 'Caja de Salud de Caminos y R.A.',
       CASE WHEN (SELECT count(*) FROM "establecimientos" WHERE "stb_estado" = 'activo') > 1
            THEN 'activo' ELSE 'inactivo' END
WHERE NOT EXISTS (
  SELECT 1 FROM "establecimientos"
  WHERE "stb_nombre" = 'Regional Tupiza - Caja de Salud de Caminos y R.A.'
);
