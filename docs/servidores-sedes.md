# Sedes independientes y sincronización hospital–producción

Preparación posterior de sincronización: principal y hospital usan Linux; Windows
queda fuera del intercambio. Se añadió la guía `deploy/sincronizacion/README.md`,
un fragmento de intervalo de cinco minutos para SymmetricDS y el diagnóstico de
sólo lectura `backend/scripts/revisar-sincronizacion.js`. **Esto no instala ni
activa la sincronización.** Faltan la conexión privada, las versiones de ambos
servidores y la reconciliación inicial de sus identidades y datos.

Última actualización: se extendió el filtro a 186 modelos operativos y se clasificó el desarrollo Windows con respaldo previo y comprobación del contenido conservado. El catálogo principal incluye 16 sedes, con El Alto. El procedimiento actual de despliegue está en `deploy/sedes/TODOS-LOS-MODULOS.md`. Producción no se modificó; la extracción física y la sincronización permanecen pendientes.

Actualización posterior: se implementó el filtro de afiliados por sede de sesión y se aplicó en desarrollo Windows con respaldo previo. Se clasificaron 110 personas y se conservaron identidades y cuentas. El procedimiento para producción está en `deploy/sedes/AFILIADOS-POR-SEDE.md`; producción no se modificó. Las secciones siguientes conservan el historial de la preparación inicial de copias. La separación física de la base hospitalaria y la sincronización siguen pendientes.

## Estado de la preparación, 18/11/2026

La aplicación Windows continúa apuntando a su base original. No se modificó su `.env` ni se accedió al servidor de producción. Se creó una copia completa local denominada `integra_revision_sedes_20261118` para revisar cambios.

En esa copia se normalizaron los dos catálogos existentes (`Establecimiento` y `FarmadocSucursal`) conforme al listado proporcionado: Oficina Nacional, Regional La Paz/Sopocachi, hospital de segundo nivel de Obrajes y ocho regionales departamentales adicionales. La página institucional de regionales es https://cajasaludcaminos.gob.bo/pages/nuestras-regionales.html. Las direcciones proceden de la información del usuario; los datos no proporcionados quedan vacíos.

Se mantuvieron los IDs de sucursales departamentales reconocidas. Tras confirmar el usuario que las sucursales incorrectas son de prueba, se eliminaron de la copia 15 sucursales, sus 18 movimientos mensuales y 14 líneas de esos movimientos. Se conservaron todas las cuentas y se dejó sin sucursal a los 11 perfiles que estaban asociados a ellas. Estos perfiles necesitan una asignación institucional antes de operar en una sede.

Los 15 establecimientos clínicos antiguos quedaron inactivos, con sus referencias conservadas. Su borrado y el tratamiento de sus dependencias clínicas siguen pendientes. No se han reasignado datos clínicos a Obrajes automáticamente.

La copia es un ambiente de revisión con todos los datos originales. **No es una base exclusiva del hospital ni tiene sincronización operativa.** No debe conectarse a producción como sustitución directa.

Los códigos del JSON son etiquetas para la preparación; aún no son claves persistidas en el modelo de datos ni identificadores para sincronizar. Los IDs enteros de la copia no deben asumirse iguales en producción.

La preparación representa cada sede en ambos catálogos, incluida Oficina Nacional. Esta equivalencia debe revisarse con la organización de farmacia: una sucursal operativa o almacén no necesariamente equivale a un establecimiento clínico.

## Herramientas disponibles

Actualización del listado: se añadieron Oficina Regional La Paz, Oficina Yacuiba, Regional Riberalta y Policonsultorio Uyuni. El catálogo de despliegue de principal/desarrollo ahora contiene 15 sedes; las 11 mencionadas en el estado inicial corresponden a la preparación anterior de la copia local. Los SQL ampliados se probaron inicialmente en esa copia. Posteriormente se aplicaron también en desarrollo al incorporar el filtro de afiliados por sesión.

Para aplicar catálogos en principal, desarrollo u hospital desde pgAdmin, ver `deploy/sedes/LEEME.md`. Los archivos autocontenidos `01_principal_y_desarrollo.sql` y `02_solo_hospital.sql` no borran datos de negocio y no habilitan la sincronización. El cambio de login para seleccionar la sede única requiere desplegar también el frontend actualizado. Ninguno de esos SQL de despliegue se ejecutó sobre la base original de desarrollo ni sobre producción durante su preparación.

Ejecutar desde `backend`. La variable `DATABASE_URL` del proceso tiene prioridad sobre `.env`. No registrar ni compartir su contraseña.

```powershell
# Solo lectura: inventario y conteos de referencias directas.
node scripts/auditar-sedes.js

# Nueva copia: exige que el destino no exista.
node scripts/crear-copia-revision-sedes.js integra_revision_sedes_NOMBRE 'C:/Program Files/PostgreSQL/18/bin'

# Plan sin escrituras en una copia (usar un nombre con letras minúsculas).
node scripts/preparar-catalogo-sedes.js integra_revision_sedes_20261118

# Normalización transaccional, exclusivamente en una base de revisión.
node scripts/preparar-catalogo-sedes.js integra_revision_sedes_20261118 --aplicar

# Revisar borrado de sucursales fuera del catálogo y reportes dependientes.
node scripts/preparar-catalogo-sedes.js integra_revision_sedes_20261118 --eliminar-sucursales-prueba

# Ejecutar ese borrado exclusivamente en la copia, tras revisar el resultado.
node scripts/preparar-catalogo-sedes.js integra_revision_sedes_20261118 --aplicar --eliminar-sucursales-prueba
```

El script de copia exige sufijo en minúsculas; reemplazar `NOMBRE` por un valor como `produccion_20261118`. `pg_dump` y `pg_restore` deben ser compatibles con la versión del servidor. La restauración no sustituye bases existentes; si falla deja el destino para inspección. Se copia la base, no los archivos externos adjuntos que pueda referenciar.

Los scripts de catálogo rechazan la base configurada como origen y destinos sin el prefijo de revisión. No están diseñados para ejecutar cambios directamente en producción. La auditoría detecta referencias directas declaradas en Prisma y columnas `establecimientoId`; no demuestra por sí sola aislamiento completo ni integridad de todas las relaciones indirectas.

## Decisiones confirmadas

- Hospital de segundo nivel de Obrajes es la sede del servidor hospitalario.
- Hospital debe seguir trabajando sin conexión a producción.
- Hospital y producción pueden consultar y editar los mismos registros hospitalarios.
- Windows se conserva como entorno principal de desarrollo, fuera del intercambio de datos.
- Sucursales ajenas al catálogo son de prueba y se pueden eliminar.

## Diseño requerido para la implementación

Cada sede tiene API y PostgreSQL propios. Producción concentra los registros autorizados de todas las sedes; hospital recibe exclusivamente los de Obrajes y los catálogos compartidos necesarios. La conexión entre servidores intercambia operaciones autenticadas; no se publica PostgreSQL como mecanismo de sincronización.

Cada registro sincronizable necesita identidad global estable (por ejemplo UUID), sede propietaria y versión. Un entero autoincremental local no sirve para fusionar bases independientes. Los registros históricos requieren una correspondencia inicial explícita; no se identifica una persona solo por nombre ni se asigna una sucursal de prueba al hospital por similitud.

Cada escritura de negocio guarda su operación pendiente en la misma transacción que modifica el registro. Esa cola debe cubrir todos los puntos de escritura y conservar el identificador de operación, nodo origen, registro, sede, versión de partida y cambios. Las operaciones relativas a transacciones completas deben aplicarse atómicamente, respetando sus dependencias.

El receptor comprueba el nodo, su sede autorizada y el identificador de operación antes de aplicar. Registra las operaciones recibidas para que reintentos o pérdida de confirmaciones no dupliquen altas, reservas ni movimientos. Solo se retira una operación pendiente cuando el receptor confirma su persistencia. Las operaciones recibidas no se reenvían como nuevas y deben conservar su origen para evitar bucles.

Si la versión de partida coincide, el receptor aplica y avanza la versión. Si ambas sedes editaron la misma versión mientras estaban desconectadas, conserva las dos propuestas en una cola de conflictos; no sobrescribe por hora del equipo. Un usuario autorizado resuelve y la resolución se propaga a ambos nodos. Los módulos clínicos, stock y reservas necesitan reglas específicas y comprobaciones de sus restricciones antes de aceptar una resolución.

Las bajas o eliminaciones sincronizadas necesitan marcas persistentes hasta su confirmación por los nodos; un borrado físico inmediato puede provocar que un registro reaparezca al reconectar. Documentos y adjuntos requieren intercambio adicional, controles de integridad y permisos propios.

La sede del servidor se fija en configuración del backend y se valida en cada consulta y escritura. En hospital no basta ocultar opciones o seleccionar automáticamente un establecimiento en el login. También deben restringirse búsquedas, exportaciones, documentos y relaciones indirectas; el servidor central conserva el acceso según permisos del usuario.

## Trabajo pendiente antes de habilitar servidores

1. Obtener una auditoría de producción en solo lectura y contrastar sus IDs, versiones del esquema y relaciones. No se ha accedido a ese servidor.
2. Completar el borrado de los establecimientos clínicos de prueba y sus dependencias en copia. Las referencias obligatorias impiden borrar solo filas del catálogo. No reasignarlas automáticamente al hospital. Asignar los perfiles de farmacia que quedaron sin sucursal según los accesos institucionales correspondientes.
3. Clasificar los datos hospitalarios reales y compartidos; actualmente existen registros sin sede y numerosas tablas dependen indirectamente de ella. La eliminación de datos de prueba no determina por sí sola qué datos reales deben viajar a Obrajes.
4. Implementar identidad global, versiones, cola de operaciones, intercambio autenticado, resolución de conflictos y sincronización de adjuntos por módulo.
5. Crear y comprobar una extracción hospitalaria independiente con usuarios y permisos apropiados. Configurar la sede única del servidor y su selección automática al ingresar.
6. Probar desconexión, reinicios, reintentos, altas simultáneas, edición concurrente, bajas, stock y restricciones clínicas en copias de ambos servidores.
7. Desplegar mediante migraciones revisadas, respaldos verificados y restauración ensayada. Habilitar primero un conjunto acotado de módulos y controlar colas y conflictos.

No ejecutar los seeds de datos de ejemplo sobre las bases institucionales: contienen sedes de otras entidades y sucursales genéricas que volverían a introducir el problema.

## Verificación inicial de la copia

Cuatro pruebas automatizadas verifican reconocimiento por departamento, rechazo de duplicados, repetición del catálogo y descubrimiento de referencias sin relación declarada. Además, se ejecutó la corrección repetidamente sobre la copia: no duplicó sedes y, después de la limpieza, una nueva revisión encontró cero sucursales adicionales por borrar. La auditoría no encontró referencias directas sin catálogo. Se compararon los movimientos conservados y todas las cuentas antes y después del borrado: permanecieron iguales. El catálogo original de Windows conserva sus 23 sucursales y 15 establecimientos activos.
