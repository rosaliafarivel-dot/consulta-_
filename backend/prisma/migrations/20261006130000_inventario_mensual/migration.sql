-- Programa conteos de almacÃ©n por periodo mensual y permite consultar el corte cerrado.
ALTER TABLE "inventarios_fisicos_cabecera"
  ADD COLUMN "ifc_periodo_mes" VARCHAR(7),
  ADD COLUMN "ifc_fecha_programada" DATE;

CREATE UNIQUE INDEX "inv_fisico_almacen_periodo_key"
  ON "inventarios_fisicos_cabecera"("ifc_almacen_id", "ifc_periodo_mes");

CREATE INDEX "inv_fisico_periodo_estado_idx"
  ON "inventarios_fisicos_cabecera"("ifc_periodo_mes", "ifc_estado");
