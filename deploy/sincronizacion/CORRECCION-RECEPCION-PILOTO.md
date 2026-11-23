# Reparar la recepción del piloto hospital — 20/11/2026

El registro de Mercury confirma envíos pero no muestra descargas del principal.
La configuración inicial omitió sym_node_security para el nodo 000 en Mercury.
PullService.isAllowedToPull requiere esa fila; sin ella omite la descarga.
DataLoaderService.loadDataFromPull autentica con la contraseña del nodo LOCAL
(018), por lo que no requiere distribuir la contraseña real del principal.

Fuentes oficiales verificadas en etiqueta 3.18.4:
- https://github.com/jumpmindinc/symmetric-ds/blob/3.18.4/symmetric-core/src/main/java/org/jumpmind/symmetric/service/impl/PullService.java
- https://github.com/jumpmindinc/symmetric-ds/blob/3.18.4/symmetric-core/src/main/java/org/jumpmind/symmetric/service/impl/DataLoaderService.java

La reparación agrega únicamente la fila local ausente con contraseña aleatoria
local, registro cerrado y cargas iniciales desactivadas. No cambia credenciales
existentes. Si la fila ya existe, informa filaPrincipalCreada=false; en ese caso
no asumir que ésta es la causa y continuar el diagnóstico sin repetir cambios.
Valida base, rol, identidad 018, nodos, seguridad local y enlace W antes de insertar
en una transacción. No toca personas ni bases reales. No cambia el controlador
en ejecución ni necesita recrear el contenedor.

En Mercury, guardar el paquete dentro de /home/kdu/integra-piloto-sync/:

```sh
tar -xzf "$HOME/integra-piloto-sync/integra-piloto-sync-recepcion-v3.tar.gz" -C "$HOME/integra-piloto-sync"
sudo -v
node "$HOME/integra-piloto-sync/preparar-piloto-symmetricds.js" reparar-recepcion "$HOME/integra-sync-piloto"
```

Sólo si devuelve filaPrincipalCreada=true, reiniciar el piloto hospital para
renovar sus cachés, sin reiniciar el API de INTEGRA:

```sh
node "$HOME/integra-sync-piloto/control.js" detener "$HOME/integra-sync-piloto"
node "$HOME/integra-sync-piloto/control.js" reanudar "$HOME/integra-sync-piloto"
```

Tras el siguiente ciclo de hasta unos cinco minutos:

```sh
node "$HOME/integra-sync-piloto/control.js" ver-pruebas "$HOME/integra-sync-piloto"
```

El UUID e5cbf752-9b99-43ce-b332-f545d6929cdc debe pasar a versión 2,
PRUEBA editada desde principal. Si no, consultar el registro del piloto Mercury.
No generar más pruebas ni repetir crear-db o crear-metadata.

Validación local: nueve pruebas pasan; incluye rechazo de bases reales, no
sobrescritura de credenciales y presencia de la referencia en nuevas preparaciones.
La ejecución y entrega de lotes deben verificarse en Mercury.
