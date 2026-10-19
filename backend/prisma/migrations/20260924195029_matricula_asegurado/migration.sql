-- Matrícula del asegurado (CNS), formato AAAA-MMDD-XYZ.
-- Nullable: el padrón anterior a la regla no la tiene; se rellena con
-- `scripts/generar-matriculas.js`. El unique es lo que obliga al dígito de
-- diferenciación cuando dos personas generan la misma clave.
ALTER TABLE "personas" ADD COLUMN "per_matricula" TEXT;

CREATE UNIQUE INDEX "personas_per_matricula_key" ON "personas"("per_matricula");
