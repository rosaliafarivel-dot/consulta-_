-- Consulta Externa: especialidades faltantes, consultores externos asociados, garantía de carnet / historia base y derivaciones jerárquicas.

-- 1. Especialidades faltantes (internas y externas)
INSERT INTO "especialidades" ("spc_nombre", "spc_codigo", "spc_descripcion", "spc_duracion_consulta", "spc_fichas_virtuales", "spc_fichas_presenciales", "spc_activa")
VALUES
  ('Medicina Interna', 'MI', 'Atención clínica de medicina interna y referencia a especialidades o consultores externos', 25, 6, 12, true),
  ('Psiquiatría', 'PSI', 'Atención psiquiátrica — Consultor Externo Asociado', 30, 0, 0, true),
  ('Urología', 'URO', 'Atención urológica — Consultor Externo Asociado', 25, 0, 0, true),
  ('Reumatología', 'REU', 'Atención reumatológica — Consultor Externo Asociado', 25, 0, 0, true),
  ('Cirugía Pediátrica', 'CIPED', 'Cirujano Pediatra — Atención Policlínico Central solo viernes', 25, 0, 4, true),
  ('Cardiología Pediátrica', 'CAPED', 'Cardiólogo Pediatra — Consultor Externo Asociado', 30, 0, 0, true)
ON CONFLICT ("spc_codigo") DO NOTHING;

-- 2. Tabla de Consultores Externos Asociados
CREATE TABLE IF NOT EXISTS "consultores_externos" (
  "sede_establecimiento_id" INTEGER,
  "cst_id" SERIAL NOT NULL,
  "cst_nombre_completo" TEXT NOT NULL,
  "cst_especialidad_nombre" TEXT NOT NULL,
  "cst_especialidad_id" INTEGER,
  "cst_direccion" TEXT NOT NULL,
  "cst_edificio" TEXT,
  "cst_piso_oficina" TEXT,
  "cst_telefono" TEXT,
  "cst_horarios" TEXT,
  "cst_atencion_policlinico" BOOLEAN NOT NULL DEFAULT false,
  "cst_convenio_vigente" BOOLEAN NOT NULL DEFAULT true,
  "cst_activo" BOOLEAN NOT NULL DEFAULT true,
  "cst_observaciones" TEXT,
  "cst_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cst_actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "consultores_externos_pkey" PRIMARY KEY ("cst_id"),
  CONSTRAINT "consultores_externos_cst_especialidad_id_fkey"
    FOREIGN KEY ("cst_especialidad_id") REFERENCES "especialidades"("spc_id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "sede_consultores_externos_idx" ON "consultores_externos"("sede_establecimiento_id");
CREATE INDEX IF NOT EXISTS "consultores_externos_esp_idx" ON "consultores_externos"("cst_especialidad_id");

-- 3. Tabla de Carpeta / Historia Base y Garantía de Carnet (CI)
CREATE TABLE IF NOT EXISTS "carpetas_garantia_carnet" (
  "sede_establecimiento_id" INTEGER,
  "cgc_id" SERIAL NOT NULL,
  "cgc_persona_id" INTEGER NOT NULL,
  "cgc_reserva_id" INTEGER,
  "cgc_numero_carpeta" TEXT NOT NULL,
  "cgc_estado_carpeta" TEXT NOT NULL DEFAULT 'ABIERTA',
  "cgc_en_cesantia" BOOLEAN NOT NULL DEFAULT false,
  "cgc_carnet_retenido" BOOLEAN NOT NULL DEFAULT false,
  "cgc_numero_documento_carnet" TEXT,
  "cgc_motivo_retencion" TEXT,
  "cgc_fecha_apertura" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cgc_fecha_retencion" TIMESTAMP(3),
  "cgc_fecha_devolucion" TIMESTAMP(3),
  "cgc_usuario_registro_id" INTEGER,
  "cgc_observaciones" TEXT,
  "cgc_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cgc_actualizado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "carpetas_garantia_carnet_pkey" PRIMARY KEY ("cgc_id"),
  CONSTRAINT "carpetas_garantia_carnet_cgc_persona_id_fkey"
    FOREIGN KEY ("cgc_persona_id") REFERENCES "personas"("per_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "sede_carpetas_garantia_carnet_idx" ON "carpetas_garantia_carnet"("sede_establecimiento_id");
CREATE INDEX IF NOT EXISTS "carpetas_garantia_persona_idx" ON "carpetas_garantia_carnet"("cgc_persona_id", "cgc_carnet_retenido");

-- 4. Extensión de interconsultas para derivación interna vs consultor externo y documentos adjuntos
ALTER TABLE "interconsultas"
  ADD COLUMN IF NOT EXISTS "itc_tipo_derivacion" TEXT NOT NULL DEFAULT 'INTERNA',
  ADD COLUMN IF NOT EXISTS "itc_especialidad_origen_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "itc_consultor_externo_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "itc_documentos_adjuntos" TEXT,
  ADD COLUMN IF NOT EXISTS "itc_codigo_derivacion" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'interconsultas_itc_consultor_externo_id_fkey'
  ) THEN
    ALTER TABLE "interconsultas"
      ADD CONSTRAINT "interconsultas_itc_consultor_externo_id_fkey"
      FOREIGN KEY ("itc_consultor_externo_id") REFERENCES "consultores_externos"("cst_id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. Precarga idempotente de los 8 Consultores Externos Asociados (CSCyRA)
INSERT INTO "consultores_externos" (
  "cst_nombre_completo", "cst_especialidad_nombre", "cst_especialidad_id",
  "cst_direccion", "cst_edificio", "cst_piso_oficina", "cst_telefono",
  "cst_horarios", "cst_atencion_policlinico", "cst_convenio_vigente", "cst_activo", "cst_observaciones"
)
SELECT v."nombre", v."esp", (SELECT e."spc_id" FROM "especialidades" e WHERE e."spc_codigo" = v."codigo" LIMIT 1),
       v."dir", v."edif", v."piso", v."tel", v."hor", v."poli", true, true, v."obs"
FROM (VALUES
  ('Dr. Gonzalo Pérez', 'Dermatología', 'DER', 'Av. 6 de Agosto Nro. 2577, entre Pedro Salazar y Pinilla', 'Edif. Las Dos Torres', 'Piso 1, Consultorio Nro. 2', '2430015', 'Atención externa previa derivación institucional', false, 'Consultor externo asociado CSCyRA'),
  ('Dra. Sandra Siacar', 'Endocrinología', 'END', 'Calle 6 de Obrajes esquina Héctor Ormachea', 'Edif. CES', 'Piso 5, Of. 504', '2783667 - 72091906', 'Atención externa previa derivación institucional', false, 'Especialidad confirmada: Endocrinología'),
  ('Dra. Samadhi Salguedo', 'Psiquiatría', 'PSI', 'Av. 6 de Agosto casi esquina Pedro Salazar', 'Edificio Los Jardines', 'Piso 3, Of. "D"', '61149303', 'Atención externa previa derivación institucional', false, 'Especialidad confirmada: Psiquiatría'),
  ('Dr. Grover Vélez', 'Urología', 'URO', 'Calle Mercado', 'Edificio Ballivián', 'Piso 4, Oficina 401', '2902359 - 71553062', 'Atención externa previa derivación institucional', false, 'Consultor externo asociado CSCyRA'),
  ('Dr. Jorge Galindo', 'Cirugía Pediátrica', 'CIPED', 'Policlínico Central Caja de Salud de Caminos y R.A.', 'Policlínico Central CSCyRA', 'Consultorio externo programado', '72566850', 'SOLO LOS DÍAS VIERNES', true, 'Cirujano Pediatra con atención en Policlínico Central solo viernes'),
  ('Dr. Ronald Peñaloza', 'Oncología Clínica', 'ONC', 'C/ Belisario Salinas Esq. Cap/Ravelo', 'Edif. Credisalud', 'Consultorio Oncología Clínica', '2442892 - 68024025', 'Atención externa previa derivación institucional', false, 'Consultor externo asociado CSCyRA'),
  ('Dr. William de la Barra', 'Cardiología Pediátrica', 'CAPED', 'Av. 6 de Agosto Esq. Pinilla', 'Edf. Torre Elizabeth', 'Planta Baja', '61012016', 'Atención externa previa derivación institucional', false, 'Cardiólogo Pediatra asociado CSCyRA'),
  ('Dr. Norman Chavarria R.', 'Reumatología', 'REU', 'Calle 6 de Obrajes entre Av. Ormachea', 'Edificio CES', 'Piso 6', '65174929', 'Atención externa previa derivación institucional', false, 'Consultor externo asociado CSCyRA')
) AS v("nombre", "esp", "codigo", "dir", "edif", "piso", "tel", "hor", "poli", "obs")
WHERE NOT EXISTS (
  SELECT 1 FROM "consultores_externos" c WHERE c."cst_nombre_completo" = v."nombre"
);
