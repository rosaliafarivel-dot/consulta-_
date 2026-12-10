-- Ciclo completo de Consulta Externa: plazo de retorno 15 días, control de File entregado/devuelto, contrareferencia recibida y Transferencia Médica Externa.

ALTER TABLE "interconsultas"
  ADD COLUMN IF NOT EXISTS "itc_destino_transferencia" TEXT;

ALTER TABLE "carpetas_garantia_carnet"
  ADD COLUMN IF NOT EXISTS "cgc_fecha_limite_retorno" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cgc_interconsulta_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "cgc_file_detalle" TEXT,
  ADD COLUMN IF NOT EXISTS "cgc_file_devuelto" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "cgc_informe_recibido" TEXT;
