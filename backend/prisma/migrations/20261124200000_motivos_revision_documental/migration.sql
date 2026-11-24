BEGIN;

-- Los registros históricos conservan su contenido. Las decisiones nuevas requieren un motivo real.
ALTER TABLE gestion_verificaciones ADD CONSTRAINT gestion_rechazo_documental_motivo
  CHECK ((NOT inconsistencia AND NOT faltante) OR
    (NOT verificado AND (inconsistencia <> faltante) AND gestion_explicacion_informada(observaciones))) NOT VALID;
ALTER TABLE gestion_decisiones ADD CONSTRAINT gestion_rechazo_declaracion_motivo
  CHECK (tipo <> 'RECHAZADA' OR gestion_explicacion_informada(motivo)) NOT VALID;

CREATE FUNCTION gestion_ultimo_numero_pago(expediente text, requisito text, documento text) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT pago->>'comprobante' FROM gestion_verificaciones
  WHERE "declaracionId" = expediente AND tipo = requisito AND instancia = documento AND pago IS NOT NULL
  ORDER BY secuencia DESC, fecha DESC, id DESC LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION gestion_reservar_pago_principal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE anterior text;
BEGIN
  IF NEW."pagoVerificado" IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    anterior := coalesce(OLD."pagoVerificado"->>'comprobante', gestion_ultimo_numero_pago(NEW.id, 'PAGO', 'principal'));
  END IF;
  IF NOT gestion_reservar_comprobante(NEW."pagoVerificado"->>'comprobante', NEW.id || ':PAGO:principal', anterior) THEN
    RAISE unique_violation USING MESSAGE = 'gestion_comprobante_duplicado';
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION gestion_reservar_pago_documental() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE desactivado boolean;
BEGIN
  IF NEW.pago IS NULL THEN RETURN NEW; END IF;
  IF NEW.tipo = 'PAGO' AND NEW.instancia = 'principal' THEN
    IF NOT EXISTS (SELECT 1 FROM gestion_declaraciones WHERE id = NEW."declaracionId" AND "pagoVerificado" = NEW.pago) THEN
      RAISE EXCEPTION 'El comprobante principal debe corresponder al pago registrado en el expediente';
    END IF;
    RETURN NEW;
  END IF;
  SELECT retirado INTO desactivado FROM gestion_verificaciones
    WHERE "declaracionId" = NEW."declaracionId" AND tipo = NEW.tipo AND instancia = NEW.instancia
    ORDER BY secuencia DESC, fecha DESC, id DESC LIMIT 1;
  IF coalesce(desactivado, false) OR NOT gestion_reservar_comprobante(NEW.pago->>'comprobante',
      NEW."declaracionId" || ':' || NEW.tipo || ':' || NEW.instancia,
      gestion_ultimo_numero_pago(NEW."declaracionId", NEW.tipo, NEW.instancia)) THEN
    RAISE unique_violation USING MESSAGE = 'gestion_comprobante_duplicado';
  END IF;
  RETURN NEW;
END; $$;

COMMIT;
