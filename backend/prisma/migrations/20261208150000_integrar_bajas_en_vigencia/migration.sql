BEGIN;
INSERT INTO menu_rol (mns_id, rls_id)
SELECT vigencia.mns_id, permiso.rls_id
FROM menus baja JOIN menu_rol permiso ON permiso.mns_id = baja.mns_id
JOIN menus vigencia ON vigencia.mns_modulo_id = baja.mns_modulo_id
WHERE baja.mns_ruta IN ('/afiliacion/bajas','/afiliacion/verificar-derechos/bajas')
  AND vigencia.mns_ruta = '/afiliacion/verificar-derechos'
ON CONFLICT DO NOTHING;
UPDATE menus SET mns_activo = false WHERE mns_ruta IN ('/afiliacion/bajas','/afiliacion/verificar-derechos/bajas');
COMMIT;
