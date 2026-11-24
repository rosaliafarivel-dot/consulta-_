# Instalar la sincronización real entre Hyperium y Mercury

Se utiliza **el mismo archivo `instalar-sync-integrado.js` en ambos equipos**, primero en Hyperium y después en Mercury. El archivo incluye el motor, la carga inicial y el instalador; no necesita extraer paquetes ni copiar otros scripts. Está preparado para los dos servidores y la configuración de transporte que ya tienen.

Guárdalo como `/home/kdu/instalar-sync-integrado.js` en ambos servidores. No hace falta modificar el `.env`, instalar versiones nuevas de Prisma ni reiniciar el backend de INTEGRA.

## Hyperium — ejecutar primero

```bash
cd /opt/lampp/htdocs/INTEGRA/backend
sudo -v && node "$HOME/instalar-sync-integrado.js" principal
```

El receptor se mantiene en `127.0.0.1:31426`, usando el proxy HTTPS `/integra-sync-real/` que ya está configurado. Se actualiza solamente `integra-sync-transporte.service`. Antes de instalar Mercury puede mostrar `identidadesConfirmadas: false`: recibirá automáticamente el documento confirmado que ya existe en Mercury.

## Mercury — ejecutar después

```bash
cd "$HOME/Documents/INTEGRA/backend"
sudo -v && node "$HOME/instalar-sync-integrado.js" hospital
```

El instalador actualiza `integra-sync-intercambio.service` y su temporizador. Ejecuta el primer intercambio y mantiene el intercambio bidireccional cada cinco minutos. Si se interrumpe Internet, las modificaciones quedan en el diario local; el siguiente intercambio retoma los pendientes.

Durante la actualización de ambos servidores el cliente anterior puede recibir `ACTUALIZAR_INSTALADOR_HOSPITAL`. Sus cambios permanecen en cola. Desaparece al instalar Mercury.

## Qué hace

- Comprueba equipo, base local, esquema capturado, archivos privados y permisos administrativos. Reutiliza la clave de transporte existente.
- Crea un respaldo PostgreSQL privado y comprueba su estructura antes de cambiar datos. **No restaura ni reemplaza `integra` con una copia anterior**.
- Importa los mapas de identidad ya instalados. Mercury entrega a Hyperium la confirmación firmada de las 729 identidades, sin traslado manual adicional.
- Usa la unión anterior sólo para proponer correspondencias verificables; los datos iniciales se publican desde las bases operativas actuales. Una correspondencia que cambió desde la revisión queda pendiente.
- En Mercury aplica la decisión ya autorizada de conservar CI para las personas 66, 103 y 106, conservando su estado anterior en el registro de migraciones. No hereda validación de un tipo documental diferente.
- Asigna registros antiguos sin una sede identificable a Oficina Nacional, según la regla autorizada. Las bitácoras sin sede mantienen su valor nulo y su procedencia.
- Captura y aplica altas, cambios y bajas con traducción de identificadores y referencias. Las transacciones incompletas esperan; si una fila presenta conflicto, se revierte todo el grupo.
- Envía los datos del hospital al principal. Desde el principal envía los del hospital y los catálogos compartidos, comprobando también la sede de sus referencias.
- Transfiere los adjuntos por bloques, verifica su SHA-256 y crea rutas locales. Un adjunto faltante queda identificado como pendiente; no se marca como sincronizado.
- Mantiene en revisión las diferencias de sucursal y las ediciones incompatibles. Conserva los eventos originales y la versión local disponible; no elige automáticamente una versión ganadora.
- Conserva cuentas, claves, roles y autorizaciones locales. Cuando es necesario identificar a un autor externo de una nota, crea una referencia **inactiva, sin permisos ni acceso**. No replica colas de envío HL7, consentimientos locales de acceso ni permisos de almacén.

No altera `integra-api.service`, `mercurio-backend`, la configuración de Apache ni el entorno Windows.

## Resultado y revisión

Cada instalación imprime su resultado y guarda `~/integra-sync-integrado/resultado-instalacion.json`. Los respaldos quedan en `~/integra-sync-integrado/respaldo-*/integra-antes.dump`, con permisos privados. Consérvalos junto con los archivos de conciliación anteriores; no los publiques ni los envíes al chat.

Para consultar el estado actualizado se usa **el mismo instalador**, desde la carpeta backend correspondiente:

```bash
node "$HOME/instalar-sync-integrado.js" principal --estado
# En Mercury:
node "$HOME/instalar-sync-integrado.js" hospital --estado
```

`cambiosAutomaticos` e `identidadesConfirmadas` indican que el procesamiento está habilitado. `entradas` muestra cuántos eventos están aplicados, esperando o en conflicto, con su código. `salientesPendientes` y `archivos.pendientes` muestran las colas restantes. `sincronizacionCompleta` sólo será verdadero cuando todas las colas y revisiones estén resueltas; puede seguir falso por las diferencias que se decidió dejar pendientes, aunque los registros independientes se estén actualizando normalmente.

Las referencias que no puedan traducirse con certeza, los eventos demasiado grandes y los archivos locales ausentes permanecen conservados y aparecen en el informe. No se aplican por aproximación. Las diferencias pendientes no se resolverán automáticamente por reinstalar.

Si la instalación falla, imprime el paso o archivo faltante y trata de restaurar las unidades de sincronización anteriores. Los datos ya confirmados no se revierten mediante una restauración automática de base, porque eso borraría cambios nuevos del servidor. El respaldo se conserva para recuperación revisada.

## Validación de la entrega

Las pruebas se ejecutan sobre dos bases PostgreSQL nuevas, aisladas y eliminadas al terminar. Cubren colisiones de IDs, altas y cambios en ambos sentidos, reintentos, conflictos, atomicidad de transacciones, diferencias de sede, adjuntos, permisos del autor importado y autenticación del transporte. El arranque de systemd y el recorrido HTTPS externo deben confirmarse ejecutando el instalador en los servidores Linux; no se han ejecutado desde Windows.
