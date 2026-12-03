BEGIN;

DO $$
DECLARE
  modulo_afiliacion INTEGER;
  modulo_subsidios INTEGER;
  orden_subsidios INTEGER;
  menu_relaciones INTEGER;
BEGIN
  SELECT "mdl_id" INTO modulo_afiliacion
  FROM "modulos" WHERE "mdl_ruta" = '/afiliacion' ORDER BY "mdl_id" LIMIT 1;

  IF modulo_afiliacion IS NOT NULL THEN
    SELECT "mns_id" INTO menu_relaciones
    FROM "menus"
    WHERE "mns_modulo_id" = modulo_afiliacion AND "mns_ruta" = '/afiliacion/relaciones'
    ORDER BY "mns_activo" DESC, "mns_id" LIMIT 1;

    IF menu_relaciones IS NULL THEN
      INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden")
      VALUES (modulo_afiliacion, 'Relaciones', 'people-outline', '/afiliacion/relaciones', 8)
      RETURNING "mns_id" INTO menu_relaciones;

      INSERT INTO "menu_rol" ("mns_id", "rls_id")
      SELECT DISTINCT menu_relaciones, permisos."rls_id"
      FROM "menu_rol" permisos
      JOIN "menus" menu ON menu."mns_id" = permisos."mns_id"
      WHERE menu."mns_modulo_id" = modulo_afiliacion AND menu."mns_ruta" = '/afiliacion/beneficiarios'
        AND menu."mns_activo"
      ON CONFLICT DO NOTHING;
    ELSE
      UPDATE "menus"
      SET "mns_nombre" = 'Relaciones', "mns_icono" = 'people-outline',
          "mns_orden" = 8, "mns_padre_id" = NULL, "mns_activo" = true
      WHERE "mns_id" = menu_relaciones;
    END IF;
  END IF;

  SELECT "mdl_id", "mdl_orden" INTO modulo_subsidios, orden_subsidios
  FROM "modulos" WHERE "mdl_ruta" = '/subsidios' ORDER BY "mdl_id" LIMIT 1;

  IF modulo_subsidios IS NOT NULL THEN
    IF orden_subsidios > 2 THEN
      UPDATE "modulos" SET "mdl_orden" = "mdl_orden" + 1
      WHERE "mdl_orden" >= 2 AND "mdl_orden" < orden_subsidios;
    END IF;
    UPDATE "modulos" SET "mdl_grupo" = 'EMR', "mdl_orden" = 2
    WHERE "mdl_id" = modulo_subsidios;
  END IF;
END $$;

COMMIT;
