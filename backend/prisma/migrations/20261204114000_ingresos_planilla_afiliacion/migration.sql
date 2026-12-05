CREATE TABLE "ingresos_planilla_afiliacion" (
    "sede_establecimiento_id" INTEGER NOT NULL,
    "ipa_empresa_id" INTEGER NOT NULL REFERENCES "empresas" ("mpr_id") ON DELETE CASCADE ON UPDATE CASCADE,
    "ipa_numero_documento" VARCHAR(10) NOT NULL,
    "ipa_complemento" VARCHAR(16) NOT NULL DEFAULT '',
    "ipa_referencia" VARCHAR(80) NOT NULL,
    "ipa_nombre_completo" VARCHAR(200) NOT NULL,
    "ipa_actualizado_en" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("sede_establecimiento_id", "ipa_empresa_id", "ipa_numero_documento", "ipa_complemento")
);

CREATE INDEX "ingresos_planilla_ci_sede_idx"
ON "ingresos_planilla_afiliacion" ("ipa_numero_documento", "sede_establecimiento_id", "ipa_complemento");
