# Piloto de transporte por HTTPS

La corrección documental ya se aplicó en la copia hospitalaria: 66, 103 y 106 a
CI, con auditoría y estado PENDIENTE. Los casos 109 y 111 se conservan por origen;
todavía no se reasignaron sus IDs. Mercury tiene datos reales que preservar.

Este piloto usa dos bases **nuevas y vacías**, diferentes de las copias anteriores:

| Servidor | Base piloto | Rol dedicado |
| --- | --- | --- |
| Hyperium | integra_revision_sedes_motor_principal | integra_sync_piloto_principal |
| Mercury | integra_revision_sedes_motor_hospital | integra_sync_piloto_hospital |

Sólo intercambia `public.integra_sync_piloto`, con UUID y mensajes sintéticos que
empiezan por PRUEBA. No captura personas, contratos, usuarios ni activos. No clona,
restaura, borra o carga datos de `integra`; no cambia el .env ni el servicio del API.
Windows no se configura como nodo institucional.

## Transporte elegido

Mercury inicia envío y recepción HTTPS hacia
`https://integra.csc.tecnologia.bo/integra-sync-piloto/sync/integra-principal-piloto`.
Hyperium espera la consulta de Mercury para devolver sus cambios; no requiere
entrar a la red del hospital. Los intentos se programan cada 300.000 ms, sin una
garantía de entrega exacta a los cinco minutos. Las colas permanecen en PostgreSQL
si se pierde la conexión.

Se usa la imagen Community oficial de JumpMind 3.18.4 verificada en Docker Hub,
fijada por su digest, no `latest`. El contenedor incluye su runtime Java; requiere
Linux amd64 y Docker. Se configura un límite de memoria de 1 GiB, usuario local,
sin capacidades adicionales y sistema raíz de sólo lectura. Escucha HTTP sólo en
`127.0.0.1:31425`; el HTTPS público termina en el servidor web existente. No se
publican el puerto del contenedor ni PostgreSQL en Internet.

La versión 3.18.1 falló en Hyperium al crear metadata: `Service was not yet
initialized!` en `ClusteredCacheManager`. Se actualiza únicamente el piloto a
3.18.4 mediante `actualizar-motor`, conservando credenciales, SQL y base creada.
El cambio está en el código oficial de `ClusteredCacheManager` de la etiqueta
3.18.4. La actualización guarda los archivos anteriores en
`respaldo-antes-3.18.4`; no requiere repetir `preparar` ni `crear-db`.

La autenticación de nodos se precarga con un secreto aleatorio compartido de 192
bits para el nodo hospital. El principal genera además su contraseña local. El
registro remoto, las cargas iniciales automáticas, la propagación de configuración
y los eventos SQL remotos quedan desactivados. Los conflictos se configuran como
USE_OLD_DATA / MANUAL: no gana automáticamente el último cambio.

## 1. Revisar requisitos, sin instalar ni crear bases

Copiar **el mismo** paquete privado `integra-piloto-sync-v1.tar.gz` a `/home/kdu/`
en ambos servidores. Contiene un secreto exclusivo del piloto: no subirlo a Git,
carpetas web ni adjuntarlo de nuevo al chat. Es distinto de la clave HMAC de los
informes de conciliación.

En cada Linux:

```sh
mkdir -p -m 700 "$HOME/integra-piloto-sync"
tar -xzf "$HOME/integra-piloto-sync-v1.tar.gz" -C "$HOME/integra-piloto-sync"
chmod 600 "$HOME/integra-piloto-sync/secretos-piloto.json"
```

En Hyperium:

```sh
cd /opt/lampp/htdocs/INTEGRA/backend
node "$HOME/integra-piloto-sync/preparar-piloto-symmetricds.js" preflight principal
```

En Mercury:

```sh
cd "$HOME/Documents/INTEGRA/backend"
node "$HOME/integra-piloto-sync/preparar-piloto-symmetricds.js" preflight hospital
```

Compartir sólo esos resúmenes. El paso lee configuración local, versiones de
herramientas y estado HTTPS; no crea archivos de configuración, roles ni bases.
Si Docker no aparece disponible, verificar su instalación compatible con Debian
antes de ejecutar las fases siguientes. No se instala automáticamente Docker,
no se cambia el firewall y no se configura el servidor web en este paso.

## 2. Preparar los archivos privados

Desde backend, con los requisitos revisados y como usuario `kdu`, no root:

```sh
# Hyperium
node "$HOME/integra-piloto-sync/preparar-piloto-symmetricds.js" preparar principal "$HOME/integra-piloto-sync/secretos-piloto.json" "$HOME/integra-sync-piloto"
```

```sh
# Mercury
node "$HOME/integra-piloto-sync/preparar-piloto-symmetricds.js" preparar hospital "$HOME/integra-piloto-sync/secretos-piloto.json" "$HOME/integra-sync-piloto"
```

Cada servidor genera una contraseña PostgreSQL distinta, localmente. Se guardan
los archivos con permisos privados. Si la carpeta existe, el programa se detiene
en vez de cambiar contraseñas. No compartir `piloto.json`, SQL de inicialización,
archivos .properties ni secretos. El control comprueba huellas de sus SQL antes
de ejecutarlos para detectar modificaciones accidentales.

## 3. Crear solamente los recursos vacíos del piloto

En cada servidor, como `kdu`, validar sudo y ejecutar uno por uno:

```sh
sudo -v
node "$HOME/integra-sync-piloto/control.js" crear-db "$HOME/integra-sync-piloto"
node "$HOME/integra-sync-piloto/control.js" crear-metadata "$HOME/integra-sync-piloto"
```

El administrador PostgreSQL crea un rol sin superusuario, CREATEDB, CREATEROLE,
BYPASSRLS ni herencia de otros roles, y una base propiedad de ese rol. No se
conceden privilegios sobre tablas de la aplicación. SymmetricDS se conecta usando
el rol nuevo. Docker descarga la imagen y crea su metadata sólo en la base piloto.
No hay captura de otras tablas.

Si existe previamente la base, el rol o la identidad de nodo, el comando se
detiene. No ejecuta DROP ni restaura encima. Un fallo entre CREATE ROLE y CREATE
DATABASE puede dejar un recurso piloto parcial; revisar antes de repetir.
Los mensajes no imprimen contraseñas, SQL privados ni filas de la aplicación.

## 4. Iniciar y configurar HTTPS

En cada servidor:

```sh
sudo -v
node "$HOME/integra-sync-piloto/control.js" iniciar "$HOME/integra-sync-piloto"
node "$HOME/integra-sync-piloto/control.js" estado "$HOME/integra-sync-piloto"
```

Se crea el contenedor `integra-sync-piloto`. Las operaciones posteriores comprueban
sus etiquetas antes de detenerlo o reanudarlo. No operan sobre `integra-api.service`
ni sobre `mercurio-backend`. El reinicio de este contenedor no implica reiniciar el
API. Un estado `running` no prueba que los nodos ya intercambien datos.

Antes de publicar la ruta HTTPS, comprobar el listener:

```sh
sudo ss -lptn 'sport = :31425'
```

Debe escuchar en **127.0.0.1:31425**, nunca en `0.0.0.0` ni `*`. Si el arranque
no respeta ese límite, detener sólo el contenedor piloto y revisar su configuración
antes de continuar. El límite también se pasa como propiedad de la JVM.

Hyperium necesita una ruta adicional en su virtualhost HTTPS real. El preparador
genera `proxy-apache.conf.example` y `proxy-nginx.conf.example`; sólo corresponde
el del servidor web efectivamente usado. Revisar el virtualhost y los módulos
activos antes de incorporarlo; no sustituir el virtualhost completo ni sus
certificados. El ejemplo Apache debe ir antes de una regla ProxyPass genérica.

No registrar las consultas HTTP del piloto: pueden contener tokens del protocolo.
Nginx desactiva el access log en esa ubicación. En Apache, agregar la condición
`env=!integra_sync_piloto` a la directiva CustomLog combinada existente; el ejemplo
incluye la marca de entorno y un log alternativo con `%U` sin consulta. Comprobar
también los logs de cualquier proxy externo que esté delante del virtualhost.
Validar la sintaxis y recargar sólo el servidor web correspondiente. No se aplicó
ningún cambio del proxy automáticamente desde este kit.

## 5. Pruebas del intercambio

Una vez verificados el arranque, la ruta HTTPS y los nodos:

```sh
# Crear una fila sintética en Mercury y consultar ambos extremos después del ciclo.
node "$HOME/integra-sync-piloto/control.js" crear-prueba "$HOME/integra-sync-piloto"
node "$HOME/integra-sync-piloto/control.js" ver-pruebas "$HOME/integra-sync-piloto"
```

Repetir la creación desde Hyperium y comprobar su llegada a Mercury. Los comandos
no aceptan nombres, documentos ni texto libre; generan sólo mensajes PRUEBA. El
UUID de una fila sirve para editarla:

```sh
node "$HOME/integra-sync-piloto/control.js" editar-prueba "$HOME/integra-sync-piloto" UUID_DE_LA_PRUEBA
```

Para probar desconexión, detener sólo el motor piloto de Mercury, crear o editar
allí una fila y reanudar. Los triggers PostgreSQL conservan la captura incluso
con el motor detenido:

```sh
node "$HOME/integra-sync-piloto/control.js" detener "$HOME/integra-sync-piloto"
# Ejecutar crear-prueba o editar-prueba y luego:
node "$HOME/integra-sync-piloto/control.js" reanudar "$HOME/integra-sync-piloto"
```

Para el conflicto, editar la misma fila en ambos extremos antes de intercambiar
las modificaciones. Debe conservarse la discrepancia en una cola con error para
resolución manual, sin sobrescribir el otro valor. No ignorar ni purgar ese lote
para hacerlo aparecer como resuelto. La prueba debe revisar valores, colas,
reintentos, ausencia de duplicados y restauración después de desconexión.

## Validación disponible y límites actuales

Se probaron generación de configuración, aislamiento de credenciales, restricciones
de nodos, intervalos, SQL de prueba y escapes. Las verificaciones automatizadas no
sustituyen una ejecución real del contenedor: en este entorno Windows no hay Docker
ni Java instalados, y no se instalaron para esta tarea. El motor todavía no se ha
ejecutado ni verificado entre los Linux. Los scripts y las plantillas son un piloto
pendiente de validación de arranque, metadata y protocolo en esos servidores.

Las bases reales siguen sin sincronización. Activar datos reales requiere terminar
la conciliación de personas, empleados, contratos y catálogos; definir IDs nuevos
sin colisión, rutas por sede, traslados, adjuntos y conflictos de negocio. No basta
cambiar db.url de este piloto a `integra`.

Referencias del proveedor consultadas el 20/11/2026:

- [Imagen oficial Community y versiones](https://hub.docker.com/r/jumpmind/symmetricds/tags).
- [Guía Community: configuración y transporte](https://symmetricds.sourceforge.net/doc/3.18/html/user-guide.html).
