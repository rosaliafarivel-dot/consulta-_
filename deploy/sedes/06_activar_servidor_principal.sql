-- Sólo en la base integra del CENTRAL, con backend actualizado.
-- No crea una sede propietaria ni cambia usuarios, contraseñas o datos de negocio.
-- La API lee esta configuración al arrancar: reiniciar integra-api.service después.
BEGIN;
DO $verificar$
BEGIN
  IF current_database() <> 'integra' THEN
    RAISE EXCEPTION 'Base incorrecta: seleccione la base integra del servidor principal';
  END IF;
END $verificar$;

CREATE TABLE IF NOT EXISTS public.integra_configuracion_servidor (
  id smallint PRIMARY KEY CHECK (id = 1),
  nombre text NOT NULL DEFAULT 'Servidor principal',
  perfil text NOT NULL CHECK (perfil IN ('principal', 'sucursal')),
  habilitado boolean NOT NULL DEFAULT false,
  base_datos text NOT NULL,
  actualizado_en timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.integra_configuracion_servidor
  (id, nombre, perfil, habilitado, base_datos, actualizado_en)
VALUES (1, 'Servidor principal', 'principal', true, current_database(), now())
ON CONFLICT (id) DO UPDATE SET nombre = EXCLUDED.nombre,
  perfil = EXCLUDED.perfil, habilitado = EXCLUDED.habilitado,
  base_datos = EXCLUDED.base_datos, actualizado_en = now();
COMMIT;

SELECT nombre, perfil, habilitado, base_datos
FROM public.integra_configuracion_servidor WHERE id = 1;
