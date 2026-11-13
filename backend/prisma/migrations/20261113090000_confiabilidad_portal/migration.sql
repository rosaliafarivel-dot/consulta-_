-- Conserva la instantánea inmutable de cada expediente y admite rectificaciones
-- solamente después de un rechazo trazable. Nunca modifica una decisión previa.
ALTER TABLE gestion_recibos ADD COLUMN datos JSONB, ADD COLUMN sello TEXT,
 ADD COLUMN complementaria BYTEA, ADD COLUMN "numeroComplementaria" TEXT;
CREATE UNIQUE INDEX "gestion_recibos_numeroComplementaria_key" ON gestion_recibos("numeroComplementaria");

CREATE OR REPLACE FUNCTION portal_proteger_presentada() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE ultima gestion_declaraciones%ROWTYPE;
BEGIN
 IF OLD."presentadaEn" IS NOT NULL THEN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'La declaracion presentada es inmutable'; END IF;
  SELECT * INTO ultima FROM gestion_declaraciones WHERE "planillaId" = OLD.pls_id
    ORDER BY "recibidoEn" DESC, id DESC LIMIT 1;
  -- Sólo sincronizar el estado respaldado por una decisión registrada.
  IF NEW.pls_estado IN ('APROBADA','RECHAZADA') AND NEW.pls_estado = ultima.estado
     AND EXISTS (SELECT 1 FROM gestion_decisiones WHERE "declaracionId" = ultima.id AND tipo = NEW.pls_estado)
     AND (to_jsonb(NEW) - ARRAY['pls_estado','pls_actualizado_en']) = (to_jsonb(OLD) - ARRAY['pls_estado','pls_actualizado_en']) THEN RETURN NEW; END IF;
  -- Abrir una nueva versión sin alterar el contenido archivado en el expediente.
  IF OLD.pls_estado = 'RECHAZADA' AND ultima.estado = 'RECHAZADA'
     AND ultima.datos->'portal' IS NOT NULL AND ultima.datos->'detalles' IS NOT NULL
     AND NEW.pls_estado = 'BORRADOR' AND NEW."presentadaEn" IS NULL
     AND NEW."clavePresentacion" IS NULL AND NEW."codigoTramite" IS NULL
     AND NEW."versionPortal" = OLD."versionPortal" + 1
     AND (to_jsonb(NEW) - ARRAY['pls_estado','pls_actualizado_en','presentadaEn','clavePresentacion','codigoTramite','versionPortal'])
       = (to_jsonb(OLD) - ARRAY['pls_estado','pls_actualizado_en','presentadaEn','clavePresentacion','codigoTramite','versionPortal']) THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'La declaracion presentada es inmutable; requiere rectificacion de un rechazo trazable';
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$;

-- Repara sólo el estado de planillas con decisión trazable; conserva montos/documentos.
UPDATE planillas_salarios p SET pls_estado = d.estado
FROM gestion_declaraciones d JOIN gestion_decisiones dec ON dec."declaracionId" = d.id
WHERE d."planillaId" = p.pls_id AND d.estado IN ('APROBADA','RECHAZADA')
 AND d.id = (SELECT x.id FROM gestion_declaraciones x WHERE x."planillaId" = p.pls_id ORDER BY x."recibidoEn" DESC, x.id DESC LIMIT 1)
 AND p.pls_estado IS DISTINCT FROM d.estado;

UPDATE matriz_control_aportes m SET
 mca_monto_adeudado = greatest(0, d.total - (d."pagoVerificado"->>'monto')::numeric),
 mca_estado_aporte = CASE WHEN (d."pagoVerificado"->>'monto')::numeric >= d.total THEN 'VIGENTE'
   WHEN m.mca_fecha_vencimiento < (CURRENT_TIMESTAMP AT TIME ZONE 'America/La_Paz')::date THEN 'EN_MORA' ELSE 'PENDIENTE' END,
 mca_fecha_pago = (d."pagoVerificado"->>'fechaPago')::date
FROM gestion_declaraciones d
WHERE d."planillaId" = m.mca_planilla_salarios_id AND d.estado = 'APROBADA'
 AND EXISTS (SELECT 1 FROM gestion_decisiones WHERE "declaracionId" = d.id AND tipo = 'APROBADA')
 AND d."pagoVerificado"->>'monto' ~ '^\d+(\.\d{1,2})?$';

-- Invalida sesiones emitidas mientras existían accesos demo universales.
UPDATE portal_accesos SET version = version + 1;
