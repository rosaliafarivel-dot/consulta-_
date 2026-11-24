BEGIN;

CREATE FUNCTION gestion_normalizar_comprobante(valor text) RETURNS text IMMUTABLE STRICT LANGUAGE sql AS $$
  SELECT translate(btrim(valor, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'),
    'abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
$$;

-- Los mismos orígenes se usan en el informe previo y para reservar el histórico.
CREATE VIEW gestion_comprobantes_historicos AS
  SELECT gestion_normalizar_comprobante(d."pagoVerificado"->>'comprobante') AS numero,
    d.id || ':PAGO:principal' AS propietario, 'verificacion' AS origen, d.id AS referencia
  FROM gestion_declaraciones d WHERE d."pagoVerificado"->>'comprobante' IS NOT NULL
  UNION ALL
  SELECT gestion_normalizar_comprobante(r.datos->'pago'->>'comprobante'),
    dec."declaracionId" || ':PAGO:principal', 'recibo', r.id
  FROM gestion_recibos r JOIN gestion_decisiones dec ON dec.id = r."decisionId"
  WHERE r.datos->'pago'->>'comprobante' IS NOT NULL
  UNION ALL
  SELECT gestion_normalizar_comprobante(partes[2]), 'ventanilla:' || partes[1], 'ventanilla', m.mca_id::text
  FROM matriz_control_aportes m CROSS JOIN LATERAL regexp_match(m.mca_observaciones,
    '^Aprobada y sellada en ventanilla mediante Planilla #([0-9]+)\. Depósito: (.+) \([^\r\n]*\) por Bs [0-9.]+\.$') AS partes
  WHERE gestion_normalizar_comprobante(partes[2]) <> 'S/N';

LOCK TABLE gestion_declaraciones, gestion_recibos, matriz_control_aportes IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT numero FROM gestion_comprobantes_historicos WHERE numero <> ''
    GROUP BY numero HAVING count(DISTINCT propietario) > 1) THEN
    RAISE EXCEPTION 'Existen comprobantes históricos duplicados. Ejecute el informe de comprobantes y regularice los conflictos antes de desplegar.';
  END IF;
END; $$;

CREATE TABLE gestion_reservas_comprobantes (
  numero TEXT PRIMARY KEY,
  propietario TEXT NOT NULL,
  "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT gestion_comprobante_normalizado CHECK (numero <> '' AND numero = gestion_normalizar_comprobante(numero))
);
INSERT INTO gestion_reservas_comprobantes (numero, propietario)
  SELECT DISTINCT numero, propietario FROM gestion_comprobantes_historicos WHERE numero <> '';
DROP VIEW gestion_comprobantes_historicos;
CREATE TRIGGER gestion_reserva_inmutable BEFORE UPDATE OR DELETE ON gestion_reservas_comprobantes
  FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();

ALTER TABLE gestion_declaraciones ADD COLUMN excepcional BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "justificacionExcepcional" TEXT;
ALTER TABLE gestion_verificaciones ADD COLUMN instancia TEXT NOT NULL DEFAULT 'principal',
  ADD COLUMN secuencia INTEGER NOT NULL DEFAULT 0, ADD COLUMN presentado BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN retirado BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "archivoId" TEXT REFERENCES gestion_documentos(id), ADD COLUMN pago JSONB;
CREATE INDEX "gestion_verificaciones_instancia_idx"
  ON gestion_verificaciones("declaracionId", tipo, instancia, secuencia);

CREATE OR REPLACE FUNCTION gestion_proteger_expediente() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'No se permite borrar expedientes'; END IF;
  IF OLD.estado <> 'PENDIENTE' OR (to_jsonb(NEW) - ARRAY['estado','revision','pagoVerificado','fueraPlazo','excepcional','justificacionExcepcional']) IS DISTINCT FROM
    (to_jsonb(OLD) - ARRAY['estado','revision','pagoVerificado','fueraPlazo','excepcional','justificacionExcepcional']) THEN
    RAISE EXCEPTION 'El expediente o su decisión son inmutables';
  END IF;
  IF NEW.estado <> 'PENDIENTE' AND NOT EXISTS (SELECT 1 FROM gestion_decisiones WHERE "declaracionId" = OLD.id AND tipo = NEW.estado) THEN
    RAISE EXCEPTION 'El cierre requiere una decisión trazable';
  END IF;
  RETURN NEW;
END; $$;

CREATE FUNCTION gestion_reservar_comprobante(valor text, titular text, valor_anterior text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE clave text := gestion_normalizar_comprobante(valor);
BEGIN
  IF clave IS NULL OR clave = '' THEN RETURN false; END IF;
  INSERT INTO gestion_reservas_comprobantes (numero, propietario) VALUES (clave, titular) ON CONFLICT (numero) DO NOTHING;
  IF FOUND THEN RETURN true; END IF;
  RETURN clave IS NOT DISTINCT FROM gestion_normalizar_comprobante(valor_anterior)
    AND EXISTS (SELECT 1 FROM gestion_reservas_comprobantes WHERE numero = clave AND propietario = titular);
END; $$;

CREATE FUNCTION gestion_reservar_pago_principal() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."pagoVerificado" IS NOT NULL AND NOT gestion_reservar_comprobante(NEW."pagoVerificado"->>'comprobante',
      NEW.id || ':PAGO:principal', CASE WHEN TG_OP = 'UPDATE' THEN OLD."pagoVerificado"->>'comprobante' END) THEN
    RAISE unique_violation USING MESSAGE = 'gestion_comprobante_duplicado';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER gestion_reservar_pago_principal AFTER INSERT OR UPDATE OF "pagoVerificado" ON gestion_declaraciones
  FOR EACH ROW EXECUTE FUNCTION gestion_reservar_pago_principal();

CREATE FUNCTION gestion_reservar_pago_documental() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE anterior text;
BEGIN
  IF NEW.pago IS NULL THEN RETURN NEW; END IF;
  IF NEW.tipo = 'PAGO' AND NEW.instancia = 'principal' THEN
    IF NOT EXISTS (SELECT 1 FROM gestion_declaraciones WHERE id = NEW."declaracionId" AND "pagoVerificado" = NEW.pago) THEN
      RAISE EXCEPTION 'El comprobante principal debe corresponder al pago registrado en el expediente';
    END IF;
    RETURN NEW;
  END IF;
  SELECT pago->>'comprobante' INTO anterior FROM gestion_verificaciones
    WHERE "declaracionId" = NEW."declaracionId" AND tipo = NEW.tipo AND instancia = NEW.instancia
    ORDER BY secuencia DESC, fecha DESC, id DESC LIMIT 1;
  IF NOT gestion_reservar_comprobante(NEW.pago->>'comprobante', NEW."declaracionId" || ':' || NEW.tipo || ':' || NEW.instancia, anterior) THEN
    RAISE unique_violation USING MESSAGE = 'gestion_comprobante_duplicado';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER gestion_reservar_pago_documental BEFORE INSERT ON gestion_verificaciones
  FOR EACH ROW EXECUTE FUNCTION gestion_reservar_pago_documental();

COMMIT;
