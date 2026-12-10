-- Soporte oficial Form. DM-11 (Solicitud de Atención Externa) y consultores adicionales (Cirugía Vascular, Oftalmología Pediátrica).

INSERT INTO "especialidades" ("spc_nombre", "spc_codigo", "spc_descripcion", "spc_duracion_consulta", "spc_fichas_virtuales", "spc_fichas_presenciales", "spc_activa")
VALUES
  ('Cirugía Vascular', 'CIRVAS', 'Atención cardiovascular / cirugía vascular — Consultor Externo Asociado', 30, 0, 0, true),
  ('Oftalmología Pediátrica', 'OFTPED', 'Oftalmología pediátrica — Consultor Externo Asociado', 25, 0, 0, true)
ON CONFLICT ("spc_codigo") DO NOTHING;

ALTER TABLE "interconsultas"
  ADD COLUMN IF NOT EXISTS "itc_tipo_atencion_dm11" TEXT DEFAULT 'VALORACION',
  ADD COLUMN IF NOT EXISTS "itc_numero_dm11" TEXT,
  ADD COLUMN IF NOT EXISTS "itc_lugar_funciones" TEXT,
  ADD COLUMN IF NOT EXISTS "itc_carpeta_garantia_id" INTEGER;

INSERT INTO "consultores_externos" (
  "cst_nombre_completo", "cst_especialidad_nombre", "cst_especialidad_id",
  "cst_direccion", "cst_edificio", "cst_piso_oficina", "cst_telefono",
  "cst_horarios", "cst_atencion_policlinico", "cst_convenio_vigente", "cst_activo", "cst_observaciones"
)
SELECT v."nombre", v."esp", (SELECT e."spc_id" FROM "especialidades" e WHERE e."spc_codigo" = v."codigo" LIMIT 1),
       v."dir", v."edif", v."piso", v."tel", v."hor", false, true, true, v."obs"
FROM (VALUES
  ('Dr. Gregorio Gardeazabal', 'Cirugía Vascular', 'CIRVAS', 'Av. 6 de Agosto (frente al Policlínico 9 de Abril)', 'Edif. Medicentro', 'Piso 2', '2441717', 'Atención externa previa emisión de Form. DM-11', 'Cardiovascular / Cirugía Vascular asociado CSCyRA'),
  ('Dra. Alejandra Torrico', 'Oftalmología Pediátrica', 'OFTPED', 'La Paz — Consultorio Oftalmología Pediátrica Asociado', 'Consultorio Externo Asociado', NULL, NULL, 'Atención externa previa emisión de Form. DM-11', 'Control / valoración por especialidad Oftalmología Pediátrica')
) AS v("nombre", "esp", "codigo", "dir", "edif", "piso", "tel", "hor", "obs")
WHERE NOT EXISTS (
  SELECT 1 FROM "consultores_externos" c WHERE c."cst_nombre_completo" = v."nombre"
);
