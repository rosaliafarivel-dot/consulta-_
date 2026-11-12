-- Protege el original incluso si un endpoint legado intenta editarlo.
-- Históricos sin código conservan NULL; no se les asigna un COT-01 artificial.
ALTER TABLE gestion_declaraciones ALTER COLUMN codigo DROP NOT NULL;
CREATE FUNCTION portal_proteger_presentada() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD."presentadaEn" IS NOT NULL THEN
  RAISE EXCEPTION 'La declaracion presentada es inmutable; requiere un procedimiento institucional de rectificacion';
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER portal_original_inmutable BEFORE UPDATE OR DELETE ON planillas_salarios
 FOR EACH ROW EXECUTE FUNCTION portal_proteger_presentada();
CREATE FUNCTION portal_proteger_nomina() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE planilla INTEGER;
BEGIN
 IF TG_OP = 'INSERT' THEN planilla := NEW.dap_planilla_id; ELSE planilla := OLD.dap_planilla_id; END IF;
 IF EXISTS (SELECT 1 FROM planillas_salarios WHERE pls_id = planilla AND "presentadaEn" IS NOT NULL) THEN
  RAISE EXCEPTION 'La nomina presentada es inmutable';
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER portal_nomina_inmutable BEFORE INSERT OR UPDATE OR DELETE ON detalles_aporte
 FOR EACH ROW EXECUTE FUNCTION portal_proteger_nomina();
