-- Datos de contacto alternativo del asegurado. Son opcionales para no impedir
-- la migración del padrón existente; el correo se valida en el servicio.
ALTER TABLE "personas"
  ADD COLUMN "per_correo_contacto" TEXT,
  ADD COLUMN "per_nombre_contacto" TEXT,
  ADD COLUMN "per_numero_contacto" TEXT;
