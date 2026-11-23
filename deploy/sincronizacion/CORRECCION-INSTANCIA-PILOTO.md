# Corrección del archivo de instancia del piloto

El registro de Hyperium del 20/11/2026 confirma que 3.18.4 supera el fallo de
caché y continúa con la instalación de metadata. Después falla al escribir
`/opt/symmetric-ds/conf/instance.uuid` porque conf no es escribible para el
usuario del contenedor. El controlador ahora crea un identificador persistente
en la carpeta privada security del piloto y monta exclusivamente ese archivo
en conf. Conserva el usuario sin privilegios y el sistema raíz de sólo lectura.

El código oficial que lee y escribe esa ruta se encuentra en:
https://github.com/jumpmindinc/symmetric-ds/blob/3.18.4/symmetric-core/src/main/java/org/jumpmind/symmetric/service/impl/ClusterService.java

Guardar el archivo `integra-piloto-sync-instancia-v2.tar.gz` en
`/home/kdu/integra-piloto-sync/` y ejecutar en Hyperium:

```sh
tar -xzf "$HOME/integra-piloto-sync/integra-piloto-sync-instancia-v2.tar.gz" -C "$HOME/integra-piloto-sync"
sudo -v
node "$HOME/integra-piloto-sync/preparar-piloto-symmetricds.js" actualizar-motor "$HOME/integra-sync-piloto"
```

Si devuelve `revisionControl: 2`, continuar:

```sh
node "$HOME/integra-sync-piloto/control.js" crear-metadata "$HOME/integra-sync-piloto"
```

Se reutilizan base, credenciales y SQL del piloto; no repetir preparar ni crear-db.
El comando de SymmetricDS revisa las tablas existentes antes de continuar. El SQL
de configuración tiene una transacción y rechaza inicializar una identidad ya
existente. Si surge otro error, detenerse y revisar su registro. No se modifica
la base de INTEGRA, Apache ni el servicio API; no se inicia sincronización real.

Validación local: ocho pruebas pasan, incluyendo montaje de instance.uuid,
persistencia del identificador y conservación de configuración y credenciales.
La ejecución Docker se debe comprobar en Hyperium.
