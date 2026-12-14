ALTER TABLE "relaciones_familiares"
  ADD COLUMN "rlf_discapacidad" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "rlf_numero_certificado_discapacidad" TEXT,
  ADD COLUMN "rlf_resolucion_procedencia" TEXT;
