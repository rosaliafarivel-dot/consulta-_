-- La matriz y el kardex acreditan cada período por su importe, incluso cuando
-- una única operación reúne varias declaraciones en el mismo recibo.
CREATE VIEW gestion_recibos_periodos AS
SELECT r.id, r.numero, r.fecha, r."decisionId", r.total, r.datos
FROM gestion_recibos r
WHERE r."operacionId" IS NULL
UNION ALL
SELECT r.id, r.numero, r.fecha, de.id, p.importe,
       (r.datos - 'periodos') || coalesce(detalle.valor, '{}'::jsonb)
FROM gestion_recibos r
JOIN gestion_operaciones op ON op.id = r."operacionId" AND op.total = r.total
JOIN gestion_operacion_periodos p ON p."operacionId" = op.id
JOIN gestion_decisiones de ON de."operacionId" = op.id AND de."declaracionId" = p."declaracionId"
LEFT JOIN LATERAL (
  SELECT valor FROM jsonb_array_elements(r.datos->'periodos') valor
  WHERE valor->>'declaracionId' = p."declaracionId"
  LIMIT 1
) detalle ON true;
