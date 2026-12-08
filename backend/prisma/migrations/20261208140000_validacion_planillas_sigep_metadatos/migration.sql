-- Incorpora soporte de metadatos y formato SIGEP en borradores de validacion de planillas publicas.
ALTER TABLE "portal_planilla_validacion"
  ADD COLUMN IF NOT EXISTS "formato" VARCHAR(20) NOT NULL DEFAULT 'ESTANDAR',
  ADD COLUMN IF NOT EXISTS "metadatos" JSONB;
