ALTER TABLE "pacientes_internados"
  ADD COLUMN "ntr_es_recien_nacido" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "ntr_observacion_censo" TEXT;

CREATE TABLE "movimientos_censo_enfermeria" (
  "mce_id" SERIAL NOT NULL,
  "mce_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "mce_paciente_id" INTEGER,
  "mce_paciente" TEXT NOT NULL,
  "mce_ci" TEXT NOT NULL DEFAULT '',
  "mce_tipo" TEXT NOT NULL,
  "mce_servicio_origen" TEXT NOT NULL DEFAULT '',
  "mce_cama_origen" TEXT NOT NULL DEFAULT '',
  "mce_servicio_destino" TEXT,
  "mce_cama_destino" TEXT,
  "mce_observacion" TEXT,
  "mce_usuario_id" INTEGER NOT NULL,
  CONSTRAINT "movimientos_censo_enfermeria_pkey" PRIMARY KEY ("mce_id")
);
CREATE INDEX "mce_fecha_servicio_idx" ON "movimientos_censo_enfermeria"("mce_fecha", "mce_servicio_origen");
CREATE INDEX "mce_paciente_fecha_idx" ON "movimientos_censo_enfermeria"("mce_paciente_id", "mce_fecha");

CREATE TABLE "cierres_censo_enfermeria" (
  "cce_id" SERIAL NOT NULL,
  "cce_fecha" DATE NOT NULL,
  "cce_cerrado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cce_usuario_id" INTEGER NOT NULL,
  "cce_detalle" JSONB NOT NULL,
  CONSTRAINT "cierres_censo_enfermeria_pkey" PRIMARY KEY ("cce_id")
);
CREATE INDEX "cce_fecha_cierre_idx" ON "cierres_censo_enfermeria"("cce_fecha", "cce_cerrado_en");
