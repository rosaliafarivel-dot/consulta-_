ALTER TABLE "conductores" ADD COLUMN "cnd_usuario_id" INTEGER;

CREATE UNIQUE INDEX "conductores_cnd_usuario_id_key" ON "conductores"("cnd_usuario_id");

ALTER TABLE "conductores"
ADD CONSTRAINT "conductores_cnd_usuario_id_fkey"
FOREIGN KEY ("cnd_usuario_id") REFERENCES "usuarios"("srs_id")
ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "roles" ("rls_id", "rls_nombre", "rls_codigo", "rls_descripcion", "rls_estado")
SELECT COALESCE(MAX("rls_id"), 0) + 1, 'Chofer', 'chofer', 'Consulta y rastreo de su vehículo asignado', 'activo'
FROM "roles"
ON CONFLICT ("rls_codigo") DO NOTHING;

SELECT setval(pg_get_serial_sequence('roles', 'rls_id'), (SELECT MAX("rls_id") FROM "roles"), true);

INSERT INTO "modulo_rol" ("mdl_id", "rls_id")
SELECT 23, "rls_id" FROM "roles" WHERE "rls_codigo" = 'chofer'
  AND EXISTS (SELECT 1 FROM "modulos" WHERE "mdl_id" = 23)
ON CONFLICT ("mdl_id", "rls_id") DO NOTHING;
