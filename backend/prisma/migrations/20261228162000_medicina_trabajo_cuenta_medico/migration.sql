-- Cuenta con la que entra cada médico a Medicina del Trabajo. No cambia las cuentas ni el catálogo de médicos.
ALTER TABLE "mdt_medicos" ADD COLUMN "mdm_usuario_id" INTEGER;
CREATE UNIQUE INDEX "mdt_medicos_sede_usuario_key" ON "mdt_medicos"("sede_establecimiento_id", "mdm_usuario_id");
