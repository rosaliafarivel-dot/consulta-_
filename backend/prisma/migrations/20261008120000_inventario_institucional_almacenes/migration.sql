-- Assign existing institutional inventory records to a physical warehouse while preserving history.
CREATE TABLE "iin_almacenes" (
  "alm_id" SERIAL NOT NULL,
  "alm_nombre" TEXT NOT NULL,
  "alm_activo" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "iin_almacenes_pkey" PRIMARY KEY ("alm_id")
);
CREATE UNIQUE INDEX "iin_almacenes_alm_nombre_key" ON "iin_almacenes"("alm_nombre");

INSERT INTO "iin_almacenes" ("alm_nombre")
SELECT DISTINCT nombre FROM (
  SELECT COALESCE(NULLIF(UPPER(BTRIM("ing_almacen")), ''), 'REGIONAL LA PAZ') AS nombre FROM "iin_ingresos"
  UNION SELECT COALESCE(NULLIF(UPPER(BTRIM("sal_almacen_origen")), ''), 'REGIONAL LA PAZ') FROM "iin_salidas"
  UNION SELECT COALESCE(NULLIF(UPPER(BTRIM("cie_almacen")), ''), 'REGIONAL LA PAZ') FROM "iin_cierres"
  UNION SELECT 'REGIONAL LA PAZ'
) AS nombres;

UPDATE "iin_cierres" SET "cie_almacen" = COALESCE(NULLIF(UPPER(BTRIM("cie_almacen")), ''), 'REGIONAL LA PAZ');
ALTER TABLE "iin_ingresos" ADD COLUMN "ing_almacen_id" INTEGER;
ALTER TABLE "iin_lotes" ADD COLUMN "lot_almacen_id" INTEGER;
ALTER TABLE "iin_salidas" ADD COLUMN "sal_almacen_id" INTEGER;
UPDATE "iin_ingresos" i
SET "ing_almacen_id" = a."alm_id"
FROM "iin_almacenes" a
WHERE a."alm_nombre" = COALESCE(NULLIF(UPPER(BTRIM(i."ing_almacen")), ''), 'REGIONAL LA PAZ');
UPDATE "iin_lotes" l
SET "lot_almacen_id" = COALESCE(
  (SELECT i."ing_almacen_id" FROM "iin_ingresos" i WHERE i."ing_id" = l."lot_ingreso_id"),
  (SELECT a."alm_id" FROM "iin_almacenes" a WHERE a."alm_nombre" = 'REGIONAL LA PAZ')
);
UPDATE "iin_salidas" s
SET "sal_almacen_id" = a."alm_id"
FROM "iin_almacenes" a
WHERE a."alm_nombre" = COALESCE(NULLIF(UPPER(BTRIM(s."sal_almacen_origen")), ''), 'REGIONAL LA PAZ');

ALTER TABLE "iin_ingresos" ALTER COLUMN "ing_almacen_id" SET NOT NULL;
ALTER TABLE "iin_lotes" ALTER COLUMN "lot_almacen_id" SET NOT NULL;
ALTER TABLE "iin_salidas" ALTER COLUMN "sal_almacen_id" SET NOT NULL;
CREATE INDEX "iin_lotes_almacen_idx" ON "iin_lotes"("lot_almacen_id", "lot_producto_id");
ALTER TABLE "iin_ingresos" ADD CONSTRAINT "iin_ingresos_ing_almacen_id_fkey"
  FOREIGN KEY ("ing_almacen_id") REFERENCES "iin_almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "iin_lotes" ADD CONSTRAINT "iin_lotes_lot_almacen_id_fkey"
  FOREIGN KEY ("lot_almacen_id") REFERENCES "iin_almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "iin_salidas" ADD CONSTRAINT "iin_salidas_sal_almacen_id_fkey"
  FOREIGN KEY ("sal_almacen_id") REFERENCES "iin_almacenes"("alm_id") ON DELETE RESTRICT ON UPDATE CASCADE;
DROP INDEX "iin_cierres_cie_periodo_key";
CREATE UNIQUE INDEX "iin_cierres_almacen_periodo_key" ON "iin_cierres"("cie_almacen", "cie_periodo");