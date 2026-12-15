BEGIN;

-- El canal de eventos consulta una versión por empleador. La versión cambia
-- dentro de la misma transacción que la operación, también con varias API.
CREATE FUNCTION cotizaciones_actualizar_version() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
DECLARE
  empresa integer;
BEGIN
  IF TG_TABLE_NAME = 'planillas_salarios' THEN
    empresa := COALESCE(NEW.pls_empresa_id, OLD.pls_empresa_id);
  ELSE
    empresa := COALESCE(NEW."empresaId", OLD."empresaId");
  END IF;
  INSERT INTO portal_sincronizacion ("empresaId", version) VALUES (empresa, 1)
  ON CONFLICT ("empresaId") DO UPDATE SET version = portal_sincronizacion.version + 1;
  RETURN NULL;
END;
$$;

CREATE TRIGGER sincronizar_planilla AFTER INSERT OR UPDATE OR DELETE ON planillas_salarios
  FOR EACH ROW EXECUTE FUNCTION cotizaciones_actualizar_version();
CREATE TRIGGER sincronizar_declaracion AFTER INSERT OR UPDATE OR DELETE ON gestion_declaraciones
  FOR EACH ROW EXECUTE FUNCTION cotizaciones_actualizar_version();
CREATE TRIGGER sincronizar_operacion AFTER INSERT OR UPDATE OR DELETE ON gestion_operaciones
  FOR EACH ROW EXECUTE FUNCTION cotizaciones_actualizar_version();

COMMIT;
