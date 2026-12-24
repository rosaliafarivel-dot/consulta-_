-- La Caja no cubre ningún porcentaje: el asegurado asume el 100 % de los gastos.
INSERT INTO reglas_subsidio (rsu_tipo_contingencia_id, rsu_vigente_desde, rsu_dias_a_cargo_empleador, rsu_porcentaje_subsidio, rsu_observacion)
SELECT tco_id, DATE '2026-01-01', 0, 0, 'Sin cobertura: el asegurado asume el 100 % de los gastos.'
FROM tipos_contingencia t
WHERE tco_codigo = 'RIESGO_EXTRAORDINARIO'
  AND NOT EXISTS (SELECT 1 FROM reglas_subsidio r WHERE r.rsu_tipo_contingencia_id = t.tco_id);
