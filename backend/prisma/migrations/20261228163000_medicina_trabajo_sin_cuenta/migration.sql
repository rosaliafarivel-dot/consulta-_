-- La cuenta de cada médico se toma de "medicos" (Personal de Salud); este módulo ya no la guarda aparte.
DROP INDEX "mdt_medicos_sede_usuario_key";
ALTER TABLE "mdt_medicos" DROP COLUMN "mdm_usuario_id";
