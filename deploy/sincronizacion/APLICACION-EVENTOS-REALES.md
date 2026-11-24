# Aplicación de eventos: avance y siguiente paso

El receptor HTTPS de Hyperium y el temporizador de Mercury están instalados.
Los acuses de recepción todavía no significan que se hayan modificado las tablas
de negocio. No cambiar manualmente `aplicacion_habilitada`.

## Código implementado en esta revisión

En `backend/sincronizacion/`:

- `aplicador.js`: motor de actualizaciones por transacción completa. Requiere
  correspondencias verificadas de las claves del registro y de sus relaciones.
  Compara anterior/remoto/local, conserva ediciones locales de otras columnas,
  rechaza conflictos de la misma columna y comprueba sujeto y sede.
- `almacen-copia.js`: ejecuta las actualizaciones tipadas en PostgreSQL únicamente
  en una base con prefijo `integra_revision_sedes_`, verifica el nombre real y
  SIEMPRE revierte la transacción. Conserva NULL SQL y JSON null por separado.
  El marcador de supresión de recaptura es local a la transacción.
- `control-aplicacion.js`: inspección de las colas reales en modo de sólo lectura,
  con comprobación del equipo y nodo. No consulta ni imprime contenido personal.

Este motor aún no está conectado al servicio de producción. No implementa la
carga inicial ni los INSERT/DELETE, no almacena resoluciones de conflictos y no
incluye una orden para habilitar aplicación automática. Los estados persistentes
de aplicación y los mapas de identidades operativos siguen pendientes. Las
políticas de campos y correspondencias usadas en pruebas son fixtures, no una
conciliación de los datos reales.

## Ejecutar ahora, una vez en cada equipo

Copiar únicamente `control-aplicacion.js` a la carpeta existente
`/home/kdu/integra-conciliacion/` en ambos equipos. El control no requiere los otros
archivos, sudo, reinstalar servicios ni reiniciar el backend.

Hyperium:

```sh
cd /opt/lampp/htdocs/INTEGRA/backend
node "$HOME/integra-conciliacion/control-aplicacion.js" estado principal
```

Mercury:

```sh
cd "$HOME/Documents/INTEGRA/backend"
node "$HOME/integra-conciliacion/control-aplicacion.js" estado hospital
```

Compartir esas dos salidas de conteos. Incluyen el ID local del hospital, que puede
ser diferente entre los equipos; no incluyen documentos, nombres o contraseñas.
Las consultas se ejecutan en una única transacción Repeatable Read / Read Only.

## Pendientes para llegar a la sincronización operativa

1. Usar los mapas y decisiones de la conciliación existente para establecer las
   correspondencias contra las bases actuales. Los IDs nuevos de la unión del
   20/11 no se pueden asumir libres hoy. Tampoco se puede trasladar sin revisión
   el mapa de sedes de la copia preparada a la base original de Mercury.
2. Añadir representaciones exactas de Decimal/BigInt al protocolo sin cambiar el
   contenido de UUIDs ya recibidos. El motor actual bloquea las modificaciones
   Decimal numéricas; no debe redondear importes del JSON del transporte v2.
3. Implementar carga inicial, creación de identidades y acuses inversos para
   nuevos registros. Los datos anteriores a la instalación de captura no aparecen
   automáticamente en el diario. Conservar los cambios posteriores al corte.
4. Completar adaptadores para referencias polimórficas, archivos externos,
   permisos locales excluidos y eliminación con dependencias. Un DELETE remoto
   no debe borrar por cascada registros propios que no estaban en origen.
5. Integrar el motor con estados duraderos de aplicación y archivo de conflictos,
   probar grupos completos sobre datos conciliados y habilitar en los servicios
   existentes después de comprobar los resultados y los respaldos.

La revisión de colas permite distinguir falta de captura, falta de entrega,
transacciones incompletas y aplicación pendiente. No reemplaza estos trabajos ni
autoriza reemplazar `integra` por una copia del 20/11.

## Validación realizada

17 pruebas unitarias y una prueba PostgreSQL sobre
`integra_revision_sedes_sync_20261119`: actualización ejecutada, traducción de
identidad, JSON null conservado y rollback comprobado. La fixture de integración
se crea y elimina mediante rollback; no escribe en la base de trabajo `integra`.

```powershell
# Desde backend, usando únicamente una copia local de revisión existente.
$env:INTEGRA_SYNC_TEST_DATABASE = 'integra_revision_sedes_sync_20261119'
.\node_modules\.bin\jest.cmd --runTestsByPath sincronizacion/aplicador.test.js sincronizacion/aplicador.integration.test.js --runInBand
```
