# Corrección del piloto en Hyperium — 20/11/2026

SymmetricDS 3.18.1 lanzó `Service was not yet initialized!` al ejecutar
`create-sym-tables`. El código oficial de 3.18.4 devuelve false cuando el
administrador de caché todavía no está inicializado:
https://github.com/jumpmindinc/symmetric-ds/blob/3.18.4/symmetric-core/src/main/java/org/jumpmind/symmetric/cache/ClusteredCacheManager.java

La imagen oficial 3.18.4 está fijada por digest:
`sha256:b2fa8c0cf8e3acad0dab55e0a3c6b9d5e92ad92b0a9aa9d43071b10b00eb154d`.

## Aplicar a la preparación existente

Guardar `integra-piloto-sync-correccion-3184.tar.gz` dentro de
`/home/kdu/integra-piloto-sync/` en Hyperium. Ejecutar:

```sh
tar -xzf "$HOME/integra-piloto-sync/integra-piloto-sync-correccion-3184.tar.gz" -C "$HOME/integra-piloto-sync"
sudo -v
node "$HOME/integra-piloto-sync/preparar-piloto-symmetricds.js" actualizar-motor "$HOME/integra-sync-piloto"
```

Si termina correctamente, continuar:

```sh
node "$HOME/integra-sync-piloto/control.js" crear-metadata "$HOME/integra-sync-piloto"
```

No repetir `preparar` ni `crear-db`: la base piloto y su tabla ya existen.
La actualización respalda archivos privados en `respaldo-antes-3.18.4`, conserva
contraseñas y SQL y reemplaza el controlador del piloto. Desactiva la creación
automática del nodo raíz para mantener la configuración manual ya preparada.
Si existe un contenedor persistente del piloto, se detiene la actualización para
revisarlo; no lo elimina. No modifica INTEGRA, su .env, el API, Apache ni otras
bases. No inicia el motor ni activa sincronización de datos reales.

El paquete de corrección no contiene secretos. Conservar el archivo original
`secretos-piloto.json`: ambos nodos deben seguir usando el mismo secreto hospital.

Validación local: ocho pruebas unitarias, incluyendo conservación de credenciales,
SQL y respaldo al repetir la actualización. El arranque Docker y la creación de
metadata deben comprobarse en Hyperium; no se ejecutaron en Windows.
