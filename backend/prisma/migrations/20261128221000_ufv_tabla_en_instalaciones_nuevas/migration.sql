-- La tabla ya existe en instalaciones que inicializaron UFV antes de esta migración.
CREATE TABLE IF NOT EXISTS "cotizaciones_ufv" (
  "ufv_id" SERIAL NOT NULL,
  "ufv_fecha" DATE NOT NULL,
  "ufv_valor" DECIMAL(14,6) NOT NULL,
  "ufv_fuente" TEXT NOT NULL DEFAULT 'BCB',
  "ufv_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ufv_actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "cotizaciones_ufv_pkey" PRIMARY KEY ("ufv_id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "cotizaciones_ufv_ufv_fecha_key" ON "cotizaciones_ufv"("ufv_fecha");
CREATE INDEX IF NOT EXISTS "cotizaciones_ufv_ufv_fecha_idx" ON "cotizaciones_ufv"("ufv_fecha");
