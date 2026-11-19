# SQL para pgAdmin: limpiar el catálogo anterior y cargar las sedes

Archivo autocontenido: `06_principal_limpiar_y_cargar_sedes.sql`.
Destino indicado por el usuario: base `integra` del servidor principal.
No se ejecutó en producción ni en la base Windows original.

1. En pgAdmin, conectar al servidor principal, seleccionar `integra` y hacer un
   respaldo Custom desde **Backup**. Comprobar que terminó correctamente.
2. Abrir **Query Tool** de esa base. Verificar el destino con:

   ```sql
   SELECT current_database(), inet_server_addr(), inet_server_port();
   ```

3. Abrir el archivo SQL completo y ejecutarlo con **F5**, sin seleccionar sólo
   una parte. Incluye `BEGIN`, bloqueos, validaciones y `COMMIT`.
4. Revisar las tres tablas de resultados: acciones de limpieza, establecimientos
   activos y sucursales activas. Deben quedar **16 sedes oficiales activas en
   cada catálogo**. La primera tabla distingue `ELIMINADA` de
   `INACTIVA_CON_REFERENCIAS`, e indica la cantidad de referencias declaradas.
5. Si aparece un error, ejecutar `ROLLBACK;` y revisar el mensaje. Los nombres
   ambiguos cancelan la operación: no se fusionan registros ni se decide qué ID
   conservar a ciegas.
6. Cerrar sesión y recargar INTEGRA para renovar el catálogo en el navegador.

## Qué se elimina y qué se conserva

El usuario confirmó que las entradas fuera de su catálogo institucional son de
prueba. Primero se reconocen las sedes oficiales por nombre normalizado y
departamento, incluidos sus alias ya definidos en el proyecto. Se conserva el
ID reconocido para mantener sus relaciones. Después se limpia el catálogo que
queda fuera de la lista y se completan las sedes oficiales que falten.

Se borran físicamente sólo las sucursales/establecimientos sin referencias
declaradas por claves foráneas. Se revisan también referencias configuradas con
`ON DELETE CASCADE` antes de intentar el borrado. Las filas vinculadas se
conservan **inactivas**, de modo que desaparezcan de la selección de sedes
activas sin borrar usuarios, reportes o información clínica. No se retiran
perfiles de usuarios ni se reasignan sus datos a otra sede. El recuento expresa
referencias de FK, no necesariamente personas distintas.

El script no borra en cascada los registros relacionados, ni altera archivos,
ni usa `TRUNCATE`. Si se quiere eliminar también información de prueba vinculada,
hay que revisar expresamente el inventario que devuelve, no ejecutar un borrado
general de tablas. Las referencias informales guardadas en texto/JSON no pueden
detectarse como claves foráneas y requieren revisión separada si existen.

Los contadores de los tres catálogos se ajustan sólo si están atrasados. Si una
secuencia usa incremento distinto de 1, la operación se cancela para no romper
una posible estrategia de IDs distribuidos. El script no requiere que existan
las nuevas columnas de sede; si la sucursal de Farmacia ya tiene esa columna,
asigna su propietario al establecimiento oficial correspondiente.

El catálogo incluye Oficina Nacional, Regional La Paz/Sopocachi, Hospital
Obrajes, las otras regionales departamentales, Oficina Regional La Paz,
Yacuiba, Riberalta, Uyuni y Policlínico El Alto. Los teléfonos y direcciones no
proporcionados no se inventan ni sustituyen datos existentes por texto vacío.

**La opción virtual “Servidor principal” no se inserta en la base.** Se habilita
en el backend según `SERVIDOR-PRINCIPAL-PRODUCCION.md`. Este archivo tampoco
habilita la sincronización, clasifica todos los datos operativos ni sustituye
las migraciones y procedimientos `03`/`04` de separación por sede.

## Verificación

Se probó en `integra_revision_sedes_global_20261118` con todas las modificaciones
de filas revertidas: eliminación de catálogos vacíos, conservación de un registro
con FK incluso cuando su FK tiene CASCADE, mantenimiento del ID de una sede
reconocida por alias, 16 sedes activas, repetición y cancelación ante duplicados.
Se comprobó conservación de los conteos de Personas, Usuarios y Reservas.

Regenerar SQL sin conectarse a ninguna base:

```text
node backend/scripts/generar-sql-principal-limpieza.js
```

Prueba únicamente sobre una copia de revisión, desde la raíz del proyecto:

```text
node backend/scripts/probar-sql-principal-limpieza.js integra_revision_sedes_global_20261118 "C:/Program Files/PostgreSQL/18/bin"
```
