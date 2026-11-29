BEGIN;

LOCK TABLE public.certificados_incapacidad IN ACCESS EXCLUSIVE MODE;

CREATE SEQUENCE public.certificados_incapacidad_numero_seq AS bigint;

-- Continuar por encima de los números emitidos, incluso si hay huecos o sedes distintas.
SELECT setval(
  'public.certificados_incapacidad_numero_seq'::regclass,
  GREATEST(COALESCE(MAX(substring(cit_numero_certificado FROM '^CIT-[0-9]{4}-([0-9]+)$')::bigint), 0), 0) + 1,
  false
) FROM public.certificados_incapacidad;

ALTER TABLE public.certificados_incapacidad
  ALTER COLUMN cit_numero_certificado SET DEFAULT '';

CREATE FUNCTION public.asignar_numero_certificado_incapacidad()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  folio text;
BEGIN
  folio := nextval('public.certificados_incapacidad_numero_seq'::regclass)::text;
  NEW.cit_numero_certificado := 'CIT-' || to_char(NEW.cit_fecha_emision, 'YYYY')
    || '-' || lpad(folio, greatest(6, length(folio)), '0');
  RETURN NEW;
END;
$$;

CREATE TRIGGER asignar_numero_certificado_incapacidad
BEFORE INSERT ON public.certificados_incapacidad
FOR EACH ROW WHEN (NEW.cit_numero_certificado = '')
EXECUTE FUNCTION public.asignar_numero_certificado_incapacidad();

COMMIT;
