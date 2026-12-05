BEGIN;
LOCK TABLE public.empresas IN SHARE ROW EXCLUSIVE MODE;

WITH patronales AS (
  SELECT left(mpr_numero_patronal, 6) AS prefijo, right(mpr_numero_patronal, 3)::integer AS registro
  FROM public.empresas
  WHERE mpr_numero_patronal ~ '^[0-9]{3}-[0-9]{5}$'
     OR mpr_numero_patronal ~ '^[0-9]{3}-[0-9]{2}-0?[0-9]{3}$'
)
INSERT INTO public.correlativos_patronales (prefijo, ultimo)
SELECT prefijo, max(registro)
FROM patronales
GROUP BY prefijo
ON CONFLICT (prefijo) DO UPDATE
SET ultimo = GREATEST(correlativos_patronales.ultimo, EXCLUDED.ultimo);

CREATE OR REPLACE FUNCTION public.asignar_numero_patronal()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  bloque text := left(NEW.mpr_numero_patronal, 6);
  cursor_patronal integer;
  correlativo integer;
BEGIN
  INSERT INTO public.correlativos_patronales (prefijo, ultimo)
  VALUES (bloque, 0)
  ON CONFLICT (prefijo) DO NOTHING;

  SELECT ultimo INTO cursor_patronal
  FROM public.correlativos_patronales
  WHERE prefijo = bloque
  FOR UPDATE;

  -- Reservar también los números equivalentes en los formatos que ya se emitieron.
  SELECT candidato INTO correlativo
  FROM generate_series(1, 999) AS numeros(candidato)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.empresas
    WHERE mpr_numero_patronal IN (
      bloque || '-' || lpad(candidato::text, 3, '0'),
      bloque || lpad(candidato::text, 3, '0'),
      bloque || '-' || lpad(candidato::text, 4, '0')
    )
  )
  ORDER BY candidato <= cursor_patronal, candidato
  LIMIT 1;

  IF correlativo IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'correlativo_patronal_agotado';
  END IF;

  UPDATE public.correlativos_patronales
  SET ultimo = correlativo
  WHERE prefijo = bloque;

  NEW.mpr_numero_patronal := bloque || '-' || lpad(correlativo::text, 3, '0');
  RETURN NEW;
END;
$$;
COMMIT;
