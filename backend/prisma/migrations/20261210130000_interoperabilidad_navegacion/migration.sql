-- Separa Interoperabilidad de Configurar y la expone como módulo de administración.
UPDATE "modulos"
SET "mdl_orden" = "mdl_orden" + 1
WHERE "mdl_id" IN (24, 25, 28);

INSERT INTO "modulos" (
  "mdl_id", "mdl_nombre", "mdl_descripcion", "mdl_icono", "mdl_ruta",
  "mdl_orden", "mdl_color", "mdl_grupo", "mdl_activo"
)
VALUES (
  36, 'Interoperabilidad',
  'Administración de la API REST y conexión con sistemas externos autorizados',
  'git-network-outline', '/interoperabilidad', 25, '#1976D2', 'Administración', true
)
ON CONFLICT ("mdl_id") DO UPDATE SET
  "mdl_nombre" = EXCLUDED."mdl_nombre",
  "mdl_descripcion" = EXCLUDED."mdl_descripcion",
  "mdl_icono" = EXCLUDED."mdl_icono",
  "mdl_ruta" = EXCLUDED."mdl_ruta",
  "mdl_orden" = EXCLUDED."mdl_orden",
  "mdl_color" = EXCLUDED."mdl_color",
  "mdl_grupo" = EXCLUDED."mdl_grupo",
  "mdl_activo" = EXCLUDED."mdl_activo";

INSERT INTO "modulo_rol" ("mdl_id", "rls_id")
SELECT 36, "rls_id" FROM "roles" WHERE "rls_id" = 1
ON CONFLICT ("mdl_id", "rls_id") DO NOTHING;

-- Reutiliza el antiguo acceso de Interoperabilidad dentro de Configurar como la
-- entrada inicial del nuevo módulo. Configurar queda sólo con Establecimientos.
INSERT INTO "menus" (
  "mns_id", "mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta",
  "mns_padre_id", "mns_orden", "mns_activo"
)
VALUES
  (1702, 36, 'Tokens de API', 'key-outline', '/interoperabilidad/tokens', NULL, 1, true),
  (3602, 36, 'Referencia de la API', 'code-slash-outline', '/interoperabilidad/endpoints', NULL, 2, true),
  (3603, 36, 'Bitácora de acceso', 'document-text-outline', '/interoperabilidad/accesos', NULL, 3, true),
  (3604, 36, 'HL7 / LIS', 'pulse-outline', '/interoperabilidad/hl7', NULL, 4, true),
  (3605, 36, 'PACS / DICOM', 'images-outline', '/interoperabilidad/pacs', NULL, 5, true)
ON CONFLICT ("mns_id") DO UPDATE SET
  "mns_modulo_id" = EXCLUDED."mns_modulo_id",
  "mns_nombre" = EXCLUDED."mns_nombre",
  "mns_icono" = EXCLUDED."mns_icono",
  "mns_ruta" = EXCLUDED."mns_ruta",
  "mns_padre_id" = EXCLUDED."mns_padre_id",
  "mns_orden" = EXCLUDED."mns_orden",
  "mns_activo" = EXCLUDED."mns_activo";

SELECT setval(pg_get_serial_sequence('modulos', 'mdl_id'), (SELECT MAX("mdl_id") FROM "modulos"), true);
SELECT setval(pg_get_serial_sequence('menus', 'mns_id'), (SELECT MAX("mns_id") FROM "menus"), true);
