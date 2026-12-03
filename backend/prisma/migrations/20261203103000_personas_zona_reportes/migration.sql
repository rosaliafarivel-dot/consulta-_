CREATE TABLE "personas_zonas" (
  "pzo_persona_id" INTEGER PRIMARY KEY REFERENCES "personas" ("per_id") ON DELETE CASCADE ON UPDATE CASCADE,
  "sede_establecimiento_id" INTEGER,
  "pzo_zona" TEXT
);
CREATE INDEX "personas_zonas_sede_idx" ON "personas_zonas" ("sede_establecimiento_id");

UPDATE "menus"
SET "mns_orden" = 10
WHERE "mns_ruta" = '/afiliacion/reportes';
