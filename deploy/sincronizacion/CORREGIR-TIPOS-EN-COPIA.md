# Decisiones de identidad — 20/11/2026

Decisiones recibidas del usuario después de revisar ambas bases:

- Los registros con IDs 109 y 111 de Hyperium y Mercury se mantienen como
  identidades independientes. No fusionar filas por igualdad del ID local.
- Para los IDs 66, 103 y 106, conservar el tipo **CI de Hyperium**. Mercury tiene
  CIE, CIE y CERT_NAC, respectivamente.

La decisión de mantener distintos queda registrada en el plan. Todavía no se
reasignaron los IDs de esos registros ni se movieron sus referencias entre bases.

## Alcance del paquete

`integra-correcciones-copia-20261120.tar.gz` contiene el corrector, su lector de
huellas, el plan con las decisiones y esta guía. No incluye la clave privada.
Reutiliza la clave que ya existe en `~/integra-conciliacion/clave-conciliacion.bin`.
Los informes de ambos servidores confirmaron la misma clave.

El programa **sólo admite copias independientes** con prefijo
`integra_revision_sedes_` y rechaza el nombre de la base origen del .env. No tiene
modo para aplicar estas escrituras al hospital real ni al principal. No requiere
reiniciar servicios ni cambiar el .env. No activa sincronización.

## En Mercury

Guardar el paquete en `/home/kdu/integra-correcciones-copia-20261120.tar.gz`.
Ejecutar:

```sh
tar -xzf "$HOME/integra-correcciones-copia-20261120.tar.gz" -C "$HOME/integra-conciliacion"
cd "$HOME/Documents/INTEGRA/backend"
node "$HOME/integra-conciliacion/corregir-tipos-documento-conciliacion.js" integra_revision_sedes_hospital_sync_20261119 "$HOME/integra-conciliacion/clave-conciliacion.bin" "$HOME/integra-conciliacion/decisiones-identidades-20261120.json" --simular
```

Debe devolver `aplicado:false`, `simulacionRevertida:true` y las tres acciones
66→CI, 103→CI y 106→CI. Si alguna fila ya tiene CI, informa `ya_tiene_CI`.
El resumen también enumera 109 y 111 como identidades que se conservarán distintas.
La simulación prueba las escrituras y la auditoría en una transacción que revierte;
puede consumir números de secuencia en la copia, sin conservar las filas.

Si la simulación termina correctamente, aplicar exclusivamente a esa copia:

```sh
node "$HOME/integra-conciliacion/corregir-tipos-documento-conciliacion.js" integra_revision_sedes_hospital_sync_20261119 "$HOME/integra-conciliacion/clave-conciliacion.bin" "$HOME/integra-conciliacion/decisiones-identidades-20261120.json" --aplicar
```

Ante un error, detenerse. No eliminar filas duplicadas ni cambiar los IDs a mano.
Compartir solamente el resumen del comando; no es necesario compartir documentos,
nombres, claves ni capturas con datos personales.

## Controles y efectos

- Verifica la clave y las huellas de número de documento, complemento, nombres,
  apellidos, nacimiento, sexo y lugar de expedición de cada fila. Si cambiaron
  desde los informes revisados, se detiene.
- Valida el tipo anterior esperado y exige número y lugar de expedición para CI.
- Comprueba duplicados de CI en toda la copia. Las restricciones PostgreSQL siguen
  activas como barrera ante una concurrencia.
- Actualiza sólo tipo de documento y estado de identidad, además de la fecha de
  actualización de Prisma. Verifica que los demás campos se conserven.
- Deja la identidad **PENDIENTE de nueva contrastación**, como exige el cambio de
  datos de identidad en la aplicación. No copia automáticamente el estado
  VALIDADO de Hyperium ni elimina el historial anterior.
- Registra la corrección y, si corresponde, la invalidación del estado en la
  auditoría de afiliación, con actor administrativo de conciliación y motivo.
- Las tres correcciones y su auditoría forman una sola transacción Serializable.
  Cualquier error revierte todo. Repetir una corrección ya aplicada no añade
  auditoría ni invalida de nuevo una identidad contrastada posteriormente.
- No cambia los IDs, las matrículas, las afiliaciones ni las relaciones familiares.

Pruebas: diez pruebas unitarias de identidades y decisiones, más integración en
una copia PostgreSQL con fixtures independientes. Se comprobaron simulación,
rollback de las tres filas por fallo de auditoría, rollback por duplicado,
preservación de validaciones históricas e idempotencia. La base original de
Windows permaneció sin modificaciones.

Esta corrección resuelve los tres tipos documentales en la copia. Continúan la
conciliación de empleados, contratos y catálogos y la preparación del intercambio;
no constituye todavía una carga inicial ni una instalación del motor de sincronía.
