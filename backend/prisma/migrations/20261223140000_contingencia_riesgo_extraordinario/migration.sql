-- Solo agrega la contingencia. El porcentaje de subsidio se configura aparte, en reglas_subsidio.
INSERT INTO tipos_contingencia (tco_codigo,tco_nombre,tco_orden,tco_activo) VALUES
('RIESGO_EXTRAORDINARIO','Riesgo extraordinario',4,true)
ON CONFLICT (tco_codigo) DO UPDATE SET tco_nombre=EXCLUDED.tco_nombre,tco_orden=EXCLUDED.tco_orden,tco_activo=true;
