-- La clasificación de registros históricos se aplica con el script de asignación,
-- después de preparar el catálogo institucional. No deducir una sede por IDs locales.
ALTER TABLE "personas" ADD COLUMN IF NOT EXISTS "per_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'personas'::regclass AND conname = 'personas_per_establecimiento_id_fkey') THEN
    ALTER TABLE "personas" ADD CONSTRAINT "personas_per_establecimiento_id_fkey"
      FOREIGN KEY ("per_establecimiento_id") REFERENCES "establecimientos"("stb_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "personas_sede_apellidos_nombres_idx"
  ON "personas"("per_establecimiento_id", "per_primer_apellido", "per_nombres");
ALTER TABLE "padron_legado" ADD COLUMN IF NOT EXISTS "pld_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'padron_legado'::regclass AND conname = 'padron_legado_pld_establecimiento_id_fkey') THEN
    ALTER TABLE "padron_legado" ADD CONSTRAINT "padron_legado_pld_establecimiento_id_fkey"
      FOREIGN KEY ("pld_establecimiento_id") REFERENCES "establecimientos"("stb_id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "padron_legado_pld_establecimiento_id_idx" ON "padron_legado"("pld_establecimiento_id");
