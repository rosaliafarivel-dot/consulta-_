BEGIN;
LOCK TABLE public.empresas IN SHARE ROW EXCLUSIVE MODE;
ALTER TABLE public.empresas ADD COLUMN mpr_regional_patronal text;

CREATE TABLE public.correlativos_patronales (
  prefijo text PRIMARY KEY,
  ultimo integer NOT NULL
);

INSERT INTO public.correlativos_patronales (prefijo, ultimo)
SELECT left(mpr_numero_patronal, 6), max(right(mpr_numero_patronal, 4)::integer)
FROM public.empresas
WHERE mpr_numero_patronal ~ '^[0-9]{3}-[0-9]{2}-[0-9]{4}$'
GROUP BY left(mpr_numero_patronal, 6);

CREATE FUNCTION public.asignar_numero_patronal()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  correlativo integer;
BEGIN
  INSERT INTO public.correlativos_patronales (prefijo, ultimo)
  VALUES (left(NEW.mpr_numero_patronal, 6), 1)
  ON CONFLICT (prefijo) DO UPDATE SET ultimo = correlativos_patronales.ultimo + 1
  RETURNING ultimo INTO correlativo;

  IF correlativo > 9999 THEN
    RAISE EXCEPTION 'El prefijo patronal agotó los cuatro dígitos disponibles';
  END IF;
  NEW.mpr_numero_patronal := NEW.mpr_numero_patronal || lpad(correlativo::text, 4, '0');
  RETURN NEW;
END;
$$;

CREATE TRIGGER asignar_numero_patronal
BEFORE INSERT ON public.empresas
FOR EACH ROW WHEN (NEW.mpr_numero_patronal ~ '^[0-9]{3}-[0-9]{2}-$')
EXECUTE FUNCTION public.asignar_numero_patronal();
COMMIT;
