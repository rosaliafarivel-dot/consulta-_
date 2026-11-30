-- Perfil de usuario: teléfono, cargo y presentación personal.
-- El cargo lo asigna un administrador; el resto lo edita cada usuario desde «Mi perfil».
ALTER TABLE "usuarios" ADD COLUMN "srs_telefono" TEXT;
ALTER TABLE "usuarios" ADD COLUMN "srs_cargo" TEXT;
ALTER TABLE "usuarios" ADD COLUMN "srs_biografia" TEXT;
