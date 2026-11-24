# Primer INSERT recibido: EventoTrazabilidad

Estado comprobado en los servidores: Mercury confirmó un evento; Hyperium lo
recibió en una transacción completa. Es un INSERT de EventoTrazabilidad. Aún no
hay prueba de aplicación de datos de personas, activos o contratos.

## Alcance del aplicador

`backend/sincronizacion/aplicar-trazabilidad-recibida.js` es autocontenido y se
ejecuta desde el backend de Hyperium. Escribe sólo INSERT de EventoTrazabilidad
recibidos desde hospital, pertenecientes a su sede 16, que traduce a sede 18 en
principal. Comprueba además el nombre institucional del hospital en destino.

El modelo tiene usuario, acción y detalle TEXTUALES, sin claves foráneas de
persona/usuario. El detalle se identifica con un prefijo de procedencia Mercury:
los números escritos en rutas y descripciones siguen siendo referencias del
hospital. No los transforma en referencias a personas del principal.

- No usa el ID remoto para escribir encima de una fila local. PostgreSQL genera
  un PK nuevo con su secuencia local.
- Guarda la correspondencia y huella en
  `integra_sync_runtime.trazabilidad_aplicada_v1`. Un reintento no duplica filas.
- Inserción, correspondencia y estado APPLICADO (valor SQL `APLICADO`) se confirman
  en una única transacción serializable; un fallo revierte los tres.
- Verifica estructura y huella del evento y la integridad del grupo recibido.
  Si la transacción contiene otro modelo u operación, queda íntegra pendiente.
- Suprime la recaptura con SET LOCAL y no vuelve a emitir la fila recibida.
- No habilita la bandera general de aplicación ni cambia los servicios actuales.
- Bloquea la aplicación si encuentra triggers adicionales que no se han revisado.

## Ejecutar en Hyperium

Copiar el archivo a `/home/kdu/integra-conciliacion/`. No requiere otros archivos
del nuevo motor. El CLI comprueba hostname, nodo, conexión local y base integra.

```sh
cd /opt/lampp/htdocs/INTEGRA/backend
node "$HOME/integra-conciliacion/aplicar-trazabilidad-recibida.js" principal --simular
```

La simulación ejecuta la inserción y hace rollback: no conserva filas de negocio,
correspondencias ni cambios de estado. **La secuencia puede consumir números**, lo
que produce huecos normales en los IDs. No repetir simulaciones innecesariamente.

Sólo si termina sin códigos pendientes, aplicar y consultar el estado:

```sh
node "$HOME/integra-conciliacion/aplicar-trazabilidad-recibida.js" principal --aplicar &&
node "$HOME/integra-conciliacion/control-aplicacion.js" estado principal
```

Con la bandeja indicada por el usuario, se espera una fila insertada y un evento
APLICADO. Si ya se aplicó, el reintento debe procesar cero filas nuevas. No cambiar
secuencias, permisos ni filas manualmente ante un error: compartir sólo el código.

## Validación

Nueve pruebas, incluida integración PostgreSQL en
`integra_revision_sedes_sync_20261119`, con fixture revertida al terminar:
inserción real, ID local diferente del remoto, conservación de la fila principal
del mismo número, reintento idempotente, simulación con rollback, reversión ante
fallo después de insertar y detección de transacción incompleta. Se comprueba el
marcador transaccional de supresión de recaptura. No se escribió en integra.

## Lo que sigue pendiente

Esta política sólo aplica la bitácora recibida. Falta la carga inicial actualizada,
las correspondencias operativas de otros modelos, inserciones y modificaciones
de negocio, representación exacta de importes, adjuntos, conflictos duraderos y
eliminaciones. No sustituir las bases actuales con la unión del 20/11 ni activar
la bandera general basándose en este primer INSERT. El transporte conserva su
contador fijo `aplicadosEnNegocio:0`; para este aplicador la prueba es el estado
APLICADO de la bandeja y su correspondencia duradera.
