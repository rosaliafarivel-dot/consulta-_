ALTER TABLE certificados_incapacidad
  ADD COLUMN cit_tipo_baja TEXT CHECK (cit_tipo_baja IN ('PRIMERA','CONTINUA')),
  ADD COLUMN cit_etapa_maternidad TEXT CHECK (cit_etapa_maternidad IN ('PRENATAL','POSNATAL'));
INSERT INTO tipos_contingencia (tco_codigo,tco_nombre,tco_orden,tco_activo) VALUES
('RIESGO_PROFESIONAL','Riesgo profesional',1,true),('MATERNIDAD','Maternidad',2,true),('ENFERMEDAD_COMUN','Enfermedad',3,true)
ON CONFLICT (tco_codigo) DO UPDATE SET tco_nombre=EXCLUDED.tco_nombre,tco_orden=EXCLUDED.tco_orden,tco_activo=true;
UPDATE tipos_contingencia SET tco_activo=false WHERE tco_codigo='ACCIDENTE_TRABAJO';
