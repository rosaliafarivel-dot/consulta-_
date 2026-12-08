UPDATE menus AS baja
SET mns_padre_id = vigencia.mns_id, mns_ruta = '/afiliacion/verificar-derechos/bajas'
FROM menus AS vigencia
WHERE baja.mns_ruta = '/afiliacion/bajas' AND vigencia.mns_ruta = '/afiliacion/verificar-derechos'
  AND baja.mns_modulo_id = vigencia.mns_modulo_id AND vigencia.mns_activo;
