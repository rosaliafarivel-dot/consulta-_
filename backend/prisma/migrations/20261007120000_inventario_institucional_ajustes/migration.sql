-- Ajustes y bajas de inventario institucional; campos para anulación trazable de salidas.
ALTER TABLE "iin_salidas"
  ADD COLUMN "sal_motivo_anulacion" TEXT,
  ADD COLUMN "sal_anulada_en" TIMESTAMP(3),
  ADD COLUMN "sal_anulada_por" INTEGER;

CREATE TABLE "iin_ajustes" (
  "aju_id" SERIAL NOT NULL,
  "aju_lote_id" INTEGER NOT NULL,
  "aju_tipo" TEXT NOT NULL,
  "aju_cantidad" INTEGER NOT NULL,
  "aju_motivo" TEXT NOT NULL,
  "aju_fecha" DATE NOT NULL,
  "aju_usuario_id" INTEGER NOT NULL,
  "aju_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "iin_ajustes_pkey" PRIMARY KEY ("aju_id")
);
CREATE INDEX "iin_ajustes_fecha_idx" ON "iin_ajustes"("aju_fecha");
CREATE INDEX "iin_ajustes_lote_idx" ON "iin_ajustes"("aju_lote_id");
ALTER TABLE "iin_ajustes" ADD CONSTRAINT "iin_ajustes_aju_lote_id_fkey"
  FOREIGN KEY ("aju_lote_id") REFERENCES "iin_lotes"("lot_id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "iin_ajustes" ADD CONSTRAINT "iin_ajustes_cantidad_positiva" CHECK ("aju_cantidad" > 0);
