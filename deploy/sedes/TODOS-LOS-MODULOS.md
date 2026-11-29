# Separación operativa por sede en INTEGRA

## Estado

Excepción local posterior: la opción virtual **Servidor principal**, exclusiva del equipo/base de desarrollo y del rol administrador, permite consulta global con «Todas las sucursales» y consulta y modificaciones limitadas a la sucursal real elegida en su barra. Cambiar la selección recarga la vista y sus datos. Conserva la sede de origen de cada registro. No se incluye en estos SQL. Para habilitarlo explícitamente en el central Linux, ver `SERVIDOR-PRINCIPAL-PRODUCCION.md`; no se activa en las sucursales. Ver `docs/servidor-principal-local.md`.

Aplicado en desarrollo Windows con respaldo PostgreSQL previo en `backend/backups`. No se modificó `.env`, no se cambiaron contraseñas y no se accedió al servidor de producción.

El catálogo principal tiene ahora **16 sedes**: se añadió Policlínico El Alto para conservar correctamente sus 254 activos identificados por zona. La institución también incluye El Alto en su [directorio oficial](https://web.cajasaludcaminos.gob.bo/site/regionales.html). No se incorporaron direcciones o teléfonos nuevos sin revisión.

## Qué cambió

- Se incorporó `sedeId` a 184 modelos operativos. Sumados a Persona y PadronLegado, quedan 186 modelos con alcance por sede en HTTP.
- El filtro se aplica en el cliente Prisma compartido: listas, búsquedas, conteos, agregados, detalles por ID y modificaciones. El administrador no tiene una excepción para leer datos operativos de otra sede.
- Las altas toman la sede firmada en el JWT o la asignada al token de interoperabilidad. Un campo `sedeId` enviado por el navegador no decide la pertenencia del registro.
- Se verifican referencias a registros de otras sedes. Las colecciones incluidas y las relaciones opcionales se filtran para evitar recuperar datos ajenos dentro de una respuesta local. Las relaciones obligatorias incoherentes impiden exponer la fila como local.
- Activos Fijos comprueba la sede también antes de subir fotos, editar, asignar o registrar salidas; los permisos por zona siguen siendo una restricción adicional.
- Se protegieron 16 consultas SQL directas de Vehículos e Inventario. Mantienen sus bloqueos `FOR UPDATE`, pero comprueban antes el registro mediante una consulta con alcance de sede. El resto de SQL crudo ejecutado durante HTTP se rechaza si no pasa por esa comprobación.
- Farmacia resuelve su sucursal desde la sede de la sesión, incluso para administradores. El dashboard no agrega departamentos sin sucursales locales. Los avisos automáticos nuevos se separan y deduplican por sede.
- Los adjuntos verifican el acceso a su entidad padre cuando su tipo identifica un modelo operativo. La propia fila del archivo también está limitada a su sede.

Los catálogos y la seguridad institucional permanecen compartidos: roles, menús, cuentas de acceso, establecimientos para el login, CIE, medicamentos, categorías, identidades legales de empleadores/proveedores y configuración institucional. Las fichas operativas, afiliados, activos, existencias, movimientos, empleados, reportes y registros de atención se filtran por sede. El listado completo con la razón de cada excepción está en `cobertura-modelos.json` y su fuente es `backend/config/catalogos-globales-sede.json`.

Un custodio o área puede participar en activos de más de una sede. Su ficha es visible donde tenga activos vinculados; sus otros bienes e historiales siguen filtrados. Un custodio nuevo sin activos pertenece a la sede donde se creó. Se conserva una sola identidad del custodio, sin duplicar personas para mostrar sus asignaciones locales.

## Clasificación de datos antiguos

`04_sedes_todos_modulos.sql` usa equivalencias explícitas para zonas, almacenes, sucursales, regionales y establecimientos reconocidos. También sigue relaciones con registros ya clasificados; cuando hay un CI sin relación formal, sólo lo utiliza si todas las coincidencias del documento pertenecen a una misma sede.

Los registros sin sede identificable se asignan a Oficina Nacional, según la indicación del usuario. No se decide una ubicación por coincidencias parciales en nombres de personas o productos. Las asignaciones ya existentes se conservan al repetir el script.

El SQL verifica conteos y huellas del contenido de las 184 tablas: sólo puede cambiar la nueva columna de sede, no los datos de negocio. Si detecta otro cambio, revierte la transacción. Para clasificar la bitácora inmutable de almacenes bloquea la tabla, suspende temporalmente su disparador de inmutabilidad, comprueba que su contenido siga igual y restaura el estado original del disparador antes de confirmar. Requiere permisos de propietario de esas tablas.

Resultado de los activos en desarrollo:

| Sede | Activos |
| --- | ---: |
| Regional La Paz / Sopocachi (zona Policlínico La Paz) | 619 |
| Hospital de Obrajes | 879 |
| Policlínico El Alto | 254 |
| Oficina Nacional, incluidos los de ubicación no identificable | 261 |
| Regional Santa Cruz | 0 |

Santa Cruz queda vacía porque los activos existentes no estaban identificados como suyos; no se trasladaron activos de La Paz para llenar esa tabla. Los nuevos activos creados en una sesión de Santa Cruz quedan allí y no se ven al ingresar en La Paz.

El reporte local de asignación se guardó en `backend/backups/revision-sedes-modulos-desarrollo.txt`. Señala 23 tipos de referencias antiguas entre registros de sedes distintas, principalmente datos clínicos de ejemplo y relaciones familiares. No se borraron ni se cambiaron esas referencias para forzar coincidencias. Deben revisarse antes de trasladar o reutilizar esos recursos. Dependiendo de la relación, el dato referenciado queda oculto o la fila no se presenta como local.

Las operaciones que intenten mezclar recursos de sedes diferentes se rechazan, incluidas las transferencias intersede. No hay una excepción automática por ser administrador; un flujo autorizado de transferencia entre sedes requiere reglas explícitas adicionales.

## Aplicar en el principal de producción

1. Hacer y comprobar un respaldo de la base de producción. Detener el backend durante la actualización para evitar mezclar código viejo con datos parcialmente clasificados.
2. Copiar el backend actualizado, incluyendo `src`, `config`, `prisma/schema.prisma` y ambas migraciones de sedes. Revisar las migraciones pendientes; ejecutar desde `backend`:

   ```text
   npx prisma migrate deploy
   npx prisma generate
   ```

3. En Query Tool de pgAdmin, comprobar la base destino con `SELECT current_database(), inet_server_addr();`.
4. Ejecutar completo `01_principal_y_desarrollo.sql` actualizado: deben quedar 16 sedes activas.
5. Ejecutar `03_afiliados_por_sede.sql` si no se había clasificado el padrón. También puede repetirse: conserva las asignaciones existentes.
6. Ejecutar completo `04_sedes_todos_modulos.sql`. Requiere catálogo principal y padrón clasificados; muestra asignaciones, controles de contenido, referencias por revisar y activos por zona. Ante un error, ejecutar `ROLLBACK;` y revisar el mensaje; no ejecutar fragmentos para saltarse el control.
7. Reiniciar el backend. El frontend debe ser la versión que envía la sede al iniciar sesión (cambio de la etapa anterior). Recargar la página y volver a ingresar para renovar token, catálogos y datos guardados en memoria.
8. Probar con un usuario administrador en Santa Cruz y luego La Paz: la lista, resumen, búsqueda y detalle por ID deben respetar la sede. Revisar también los flujos usados en esa instalación.

El archivo SQL incluye su propia estructura para pgAdmin. Si se ejecuta antes de `prisma migrate deploy`, las migraciones son idempotentes y Prisma puede registrar la estructura después sin duplicar columnas. **Ejecutar sólo SQL sin publicar el backend no activa el filtro.**

## Servidor hospitalario

Las migraciones de estructura son las mismas. El catálogo hospitalario usa `02_solo_hospital.sql`. No ejecutar `04_sedes_todos_modulos.sql` sobre un catálogo de sede única: su clasificación histórica está diseñada para principal/desarrollo con todas las sedes.

Una copia destinada al hospital debe contener únicamente los datos autorizados de esa sede. El filtro HTTP no elimina datos de la base ni los protege frente a alguien con acceso directo a PostgreSQL. La extracción física exclusiva y la sincronización sin conexión entre servidores siguen pendientes.

## Pruebas y límites

- Pruebas con PostgreSQL real en una copia nueva del desarrollo: consultas sobre 186 modelos; IDs ajenos rechazados en 170 modelos con datos disponibles; listados, resumen, modificación, asignación y fotos de Activos; Almacenes, RRHH y sucursal de Farmacia.
- Altas reales de un activo y un empleado de prueba en Santa Cruz: la sede se tomó de la sesión a pesar de enviar otra en el cuerpo. La Paz no pudo abrirlos. Los registros temporales se retiraron de la copia.
- Comprobación de SQL: sin autorización se bloqueó, con ID ajeno se devolvió 404 y con un registro propio se conservó el acceso.
- Regresión HTTP del padrón: sesiones, afiliados, relaciones, acreditación, fotos, adjuntos y listas anidadas siguieron pasando.
- La suite general pasó 773 pruebas y mantuvo 39 fallos en las mismas 10 suites que ya fallaban antes de este cambio; no se declara que toda la suite esté aprobada. Los resultados están en `backend/backups/pruebas-sedes-modulos.json`.

Los scripts y tareas administrativas fuera de HTTP no se limitan automáticamente a una sede: deben consultar y escribir con sede explícita. Los jobs de Farmacia ahora reciben y guardan la sede de cada sucursal al emitir notificaciones. Un registro nuevo sin sede insertado directamente en la base no se muestra a una sesión regional.

Para repetir las pruebas, sólo en una copia de revisión preparada:

```text
node scripts/probar-sedes-modulos.js integra_revision_sedes_global_20261118
node scripts/probar-aislamiento-afiliacion.js integra_revision_sedes_global_20261118
```

Para regenerar los SQL de despliegue después de revisar cambios del catálogo, desde `backend`:

```text
node scripts/generar-sql-sedes.js
node scripts/generar-sql-afiliados-sede.js
node scripts/generar-sql-sedes-modulos.js
```

`extender-esquema-sedes.js` fue una herramienta de preparación de esta migración. No debe reutilizarse para sobrescribir una migración aplicada con cambios: incorpora una comprobación que lo rechaza. Los cambios futuros de estructura requieren una migración nueva y revisión de la clasificación.
