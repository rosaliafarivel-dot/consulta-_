CREATE TABLE "cargas_planilla_afiliacion" (
    "sede_establecimiento_id" INTEGER NOT NULL,
    "empresa_id" INTEGER NOT NULL REFERENCES "empresas" ("mpr_id") ON DELETE CASCADE ON UPDATE CASCADE,
    "archivo" TEXT NOT NULL,
    "filas" JSONB NOT NULL,
    "actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("sede_establecimiento_id", "empresa_id")
);
