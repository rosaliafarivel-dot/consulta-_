-- Migración aditiva: conserva expedientes, adjuntos, recibos y tablas históricas.
ALTER TABLE planillas_salarios ADD COLUMN "codigoTramite" TEXT,
 ADD COLUMN "portalDatos" JSONB, ADD COLUMN "presentadaEn" TIMESTAMP(3),
 ADD COLUMN "clavePresentacion" TEXT, ADD COLUMN "versionPortal" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "planillas_salarios_codigoTramite_key" ON planillas_salarios("codigoTramite");
CREATE UNIQUE INDEX "planillas_salarios_clavePresentacion_key" ON planillas_salarios("clavePresentacion");
ALTER TABLE gestion_verificaciones ADD COLUMN faltante BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE portal_accesos (
 "empresaId" INTEGER PRIMARY KEY REFERENCES empresas(mpr_id) ON DELETE RESTRICT,
 "numeroPatronal" TEXT NOT NULL UNIQUE, "passwordHash" TEXT NOT NULL,
 "debeCambiarPassword" BOOLEAN NOT NULL DEFAULT true,
 activo BOOLEAN NOT NULL DEFAULT true, version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE portal_sincronizacion ("empresaId" INTEGER PRIMARY KEY, version BIGINT NOT NULL DEFAULT 0);
INSERT INTO portal_sincronizacion ("empresaId") SELECT mpr_id FROM empresas;
CREATE FUNCTION portal_notificar_cambio() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE empresa INTEGER;
BEGIN
 IF TG_TABLE_NAME = 'empresas' THEN empresa := NEW.mpr_id;
 ELSIF TG_TABLE_NAME = 'planillas_salarios' THEN empresa := NEW.pls_empresa_id;
 ELSE empresa := NEW."empresaId";
 END IF;
 INSERT INTO portal_sincronizacion ("empresaId", version) VALUES (empresa, 1)
 ON CONFLICT ("empresaId") DO UPDATE SET version = portal_sincronizacion.version + 1;
 RETURN NEW;
END; $$;
CREATE TRIGGER portal_empresa_cambio AFTER INSERT OR UPDATE ON empresas FOR EACH ROW EXECUTE FUNCTION portal_notificar_cambio();
CREATE TRIGGER portal_planilla_cambio AFTER INSERT OR UPDATE ON planillas_salarios FOR EACH ROW EXECUTE FUNCTION portal_notificar_cambio();
CREATE TRIGGER portal_declaracion_cambio AFTER INSERT OR UPDATE ON gestion_declaraciones FOR EACH ROW EXECUTE FUNCTION portal_notificar_cambio();
CREATE TRIGGER portal_acceso_cambio AFTER INSERT OR UPDATE ON portal_accesos FOR EACH ROW EXECUTE FUNCTION portal_notificar_cambio();
