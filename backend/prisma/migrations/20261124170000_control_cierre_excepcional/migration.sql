BEGIN;

CREATE FUNCTION gestion_explicacion_informada(valor text) RETURNS boolean IMMUTABLE LANGUAGE sql AS $$
  SELECT coalesce(btrim(valor, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') <> '', false);
$$;

CREATE FUNCTION gestion_exigir_explicacion_decision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- El trigger de expediente pendiente ya ha tomado el bloqueo de esta fila.
  IF EXISTS (SELECT 1 FROM gestion_declaraciones d WHERE d.id = NEW."declaracionId"
    AND d.excepcional AND NOT gestion_explicacion_informada(d."justificacionExcepcional")) THEN
    RAISE check_violation USING MESSAGE = 'Debe registrar una explicación del caso excepcional antes de aprobar o rechazar la declaración.';
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER gestion_decision_requiere_explicacion BEFORE INSERT ON gestion_decisiones
  FOR EACH ROW EXECUTE FUNCTION gestion_exigir_explicacion_decision();

-- Protege los cierres nuevos y conserva las decisiones históricas inmutables.
ALTER TABLE gestion_declaraciones ADD CONSTRAINT gestion_cierre_excepcional_explicado
  CHECK (estado = 'PENDIENTE' OR NOT excepcional OR gestion_explicacion_informada("justificacionExcepcional")) NOT VALID;

COMMIT;
