-- Reversión exclusivamente para una instalación SIN expedientes.
-- No ejecutar sobre registros institucionales. Con datos, conservar las tablas
-- y revertir sólo el despliegue de aplicación tras respaldo y procedimiento aprobado.
BEGIN;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM gestion_declaraciones)
    OR EXISTS (SELECT 1 FROM gestion_eventos)
  THEN RAISE EXCEPTION 'Reversión bloqueada: existen expedientes o eventos que deben conservarse'; END IF;
END $$;
DROP TABLE gestion_eventos;
DROP TABLE gestion_documentos;
DROP TABLE gestion_verificaciones;
DROP TABLE gestion_recibos;
DROP TABLE gestion_decisiones;
DROP TABLE gestion_declaraciones;
DROP FUNCTION gestion_solo_adicion();
DROP FUNCTION gestion_proteger_expediente();
DROP FUNCTION gestion_proteger_recibo();
DROP FUNCTION gestion_exigir_pendiente();
COMMIT;
