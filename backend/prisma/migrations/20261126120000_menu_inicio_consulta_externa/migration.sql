BEGIN;

-- La pantalla ya existe; agregar su acceso antes de Admisión.
UPDATE public.menus
SET mns_nombre = 'Inicio de Consulta Externa',
    mns_icono = 'grid-outline', mns_orden = 0, mns_activo = TRUE
WHERE mns_modulo_id = 4 AND mns_ruta = '/consulta-externa/dashboard';

INSERT INTO public.menus
  (mns_id, mns_modulo_id, mns_nombre, mns_icono, mns_ruta, mns_padre_id, mns_orden, mns_activo)
SELECT 400, 4, 'Inicio de Consulta Externa', 'grid-outline', '/consulta-externa/dashboard', NULL, 0, TRUE
WHERE EXISTS (SELECT 1 FROM public.modulos WHERE mdl_id = 4)
  AND NOT EXISTS (SELECT 1 FROM public.menus WHERE mns_modulo_id = 4 AND mns_ruta = '/consulta-externa/dashboard');

COMMIT;
