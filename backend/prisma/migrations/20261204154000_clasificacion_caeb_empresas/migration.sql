CREATE TABLE public.empresas_caeb (
  empresa_id integer PRIMARY KEY REFERENCES public.empresas (mpr_id) ON UPDATE CASCADE ON DELETE CASCADE,
  codigo varchar(5) CHECK (codigo ~ '^[0-9]{5}$')
);
