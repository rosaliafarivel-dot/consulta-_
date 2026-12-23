BEGIN;

DO $$
DECLARE
  modulo_vigencia INTEGER;
BEGIN
  LOCK TABLE "modulos", "menus" IN SHARE ROW EXCLUSIVE MODE;

  SELECT "mdl_id" INTO modulo_vigencia
  FROM "modulos"
  WHERE "mdl_ruta" = '/vigencia-derechos'
  ORDER BY "mdl_id"
  LIMIT 1;

  IF modulo_vigencia IS NULL THEN
    RAISE EXCEPTION 'No se encontró el módulo de Vigencia de Derechos.';
  END IF;

  -- El orden visible se normaliza en la API como 1.25: después de Cotizaciones
  -- y Mora y antes de Reserva de Fichas.
  UPDATE "modulos"
  SET "mdl_nombre" = 'Vigencia de Derechos',
      "mdl_orden" = 6,
      "mdl_grupo" = 'EMR',
      "mdl_activo" = true
  WHERE "mdl_id" = modulo_vigencia;

  -- Consulta, CIT y Reportes se muestran como pestañas dentro de la página;
  -- evitar una segunda columna lateral duplicada para este módulo.
  UPDATE "menus"
  SET "mns_activo" = false
  WHERE "mns_modulo_id" = modulo_vigencia;

  -- Retirar el acceso antiguo de la navegación secundaria de Afiliación.
  UPDATE "menus"
  SET "mns_activo" = false
  WHERE "mns_ruta" IN (
    '/afiliacion/verificar-derechos',
    '/afiliacion/verificar-derechos/bajas',
    '/afiliacion/reportes',
    '/afiliacion/bajas'
  );
END $$;

COMMIT;
