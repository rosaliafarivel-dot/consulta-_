BEGIN;

ALTER TABLE gestion_declaraciones DROP CONSTRAINT IF EXISTS gestion_estado,
  ADD CONSTRAINT gestion_estado CHECK (estado IN ('PENDIENTE', 'APROBADA', 'RECHAZADA', 'OBSERVADA'));
ALTER TABLE gestion_decisiones DROP CONSTRAINT IF EXISTS gestion_decision_tipo,
  ADD CONSTRAINT gestion_decision_tipo CHECK (tipo IN ('APROBADA', 'RECHAZADA', 'OBSERVADA')
    AND (tipo = 'APROBADA' OR gestion_explicacion_informada(motivo))) NOT VALID;
ALTER TABLE gestion_operaciones DROP CONSTRAINT IF EXISTS gestion_operaciones_estado_check,
  ADD CONSTRAINT gestion_operaciones_estado_check CHECK (estado IN ('ABIERTA', 'APROBADA', 'RECHAZADA', 'OBSERVADA', 'CANCELADA'));
ALTER TABLE gestion_operaciones DROP CONSTRAINT IF EXISTS gestion_observacion_operacion_motivo;
ALTER TABLE gestion_operaciones ADD CONSTRAINT gestion_observacion_operacion_motivo
  CHECK (estado <> 'OBSERVADA' OR (motivo IS NOT NULL AND motivo ~ '[^[:space:]]'));

CREATE OR REPLACE FUNCTION portal_proteger_presentada() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ultima gestion_declaraciones%ROWTYPE;
BEGIN
  IF OLD."presentadaEn" IS NOT NULL THEN
    IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'La declaracion presentada es inmutable'; END IF;
    SELECT * INTO ultima FROM gestion_declaraciones WHERE "planillaId" = OLD.pls_id
      ORDER BY "recibidoEn" DESC, id DESC LIMIT 1;
    IF NEW.pls_estado IN ('APROBADA','RECHAZADA','OBSERVADA') AND NEW.pls_estado = ultima.estado
       AND EXISTS (SELECT 1 FROM gestion_decisiones WHERE "declaracionId" = ultima.id AND tipo = NEW.pls_estado)
       AND (to_jsonb(NEW) - ARRAY['pls_estado','pls_actualizado_en']) = (to_jsonb(OLD) - ARRAY['pls_estado','pls_actualizado_en']) THEN RETURN NEW; END IF;
    IF OLD.pls_estado IN ('RECHAZADA', 'OBSERVADA') AND ultima.estado = OLD.pls_estado
       AND EXISTS (SELECT 1 FROM gestion_decisiones WHERE "declaracionId" = ultima.id AND tipo = OLD.pls_estado)
       AND NOT EXISTS (SELECT 1 FROM gestion_decisiones d JOIN gestion_recibos r ON r."decisionId" = d.id OR r."operacionId" = d."operacionId" WHERE d."declaracionId" = ultima.id)
       AND ultima.datos->'portal' IS NOT NULL AND ultima.datos->'detalles' IS NOT NULL
       AND NEW.pls_estado = 'BORRADOR' AND NEW."presentadaEn" IS NULL
       AND NEW."clavePresentacion" IS NULL AND NEW."codigoTramite" IS NULL
       AND NEW."versionPortal" = OLD."versionPortal" + 1
       AND (to_jsonb(NEW) - ARRAY['pls_estado','pls_actualizado_en','presentadaEn','clavePresentacion','codigoTramite','versionPortal'])
         = (to_jsonb(OLD) - ARRAY['pls_estado','pls_actualizado_en','presentadaEn','clavePresentacion','codigoTramite','versionPortal']) THEN RETURN NEW; END IF;
    RAISE EXCEPTION 'La declaracion presentada es inmutable; requiere rectificacion de una devolucion trazable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$;

COMMIT;
