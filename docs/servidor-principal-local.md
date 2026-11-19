# Servidor principal: desarrollo y central de producción

Actualización: también puede habilitarse explícitamente en Linux/producción. Seguir `deploy/sedes/SERVIDOR-PRINCIPAL-PRODUCCION.md`; no se habilita copiando SQL ni la configuración Windows.

Se añadió **Servidor principal** al selector del login del entorno Windows de desarrollo. Es una opción virtual de administración, no un establecimiento físico ni una copia de los datos.

## Uso

1. Reiniciar el backend para cargar la configuración local.
2. Recargar el frontend y cerrar la sesión anterior.
3. Elegir **Servidor principal** e ingresar con una cuenta cuyo rol sea `admin`.

La sesión muestra los datos de todas las sedes existentes en la base local, incluidos registros con referencias históricas entre sedes y registros sin asignación. Se identifica con una banda persistente: **Servidor principal**, que incluye un selector de sucursal para consultar y operar.

Para registrar, editar, asignar, trasladar o eliminar, elegir primero una **sucursal de operación** real y activa en esa banda. Al seleccionar una sede se filtran las consultas y se recarga la página para limpiar cachés y vistas anteriores. La opción **Todas las sucursales** restaura la consulta global; en esa opción se requiere seleccionar una sede antes de registrar o editar. Las modificaciones se limitan a los registros de la sucursal elegida y conservan su propietario; las altas pertenecen a esa sucursal. Si el registro corresponde a otra sede, elegir esa sede antes de guardar. Los traslados siguen sujetos a las reglas del formulario correspondiente; editar una ficha no cambia por sí solo su pertenencia.

El backend valida `X-Integra-Sede-Operacion` cuando llega en una consulta de la sesión principal y lo exige para modificar. Sin cabecera, las consultas son globales; con una sede válida se filtran por esa sede. Sin selección devuelve `400 principal_seleccione_sede`; un registro de otra sede queda fuera de alcance (`404`). También valida las referencias asociadas para impedir relaciones accidentales entre sucursales. El navegador adjunta la sede seleccionada tanto a consultas como a modificaciones. Las sesiones ordinarias ignoran esa cabecera y conservan la sede firmada en su JWT. Los catálogos institucionales compartidos mantienen su alcance compartido.

Esto permite gestionar desde esta base los registros disponibles durante una contingencia de la sede. **No conecta ni sincroniza bases independientes**: si el hospital guarda datos en otro servidor, sus cambios sólo estarán disponibles aquí cuando exista un mecanismo de sincronización. La edición en ambos servidores requiere además resolución de conflictos y trazabilidad. Esa parte sigue pendiente.

La auditoría interna de accesos continúa funcionando; las escrituras auditadas toman la sucursal de operación. No se creó una cuenta nueva ni se modificaron contraseñas.

Las sesiones de Hospital, Santa Cruz y las demás sucursales mantienen su filtro obligatorio. El rol administrador por sí solo no habilita la vista global: debe elegirse esta opción y el servidor debe autorizarla.

## Sólo este entorno

La configuración se habilitó únicamente en `backend/.env`, que está excluido de Git. Se exige simultáneamente:

- `SERVIDOR_PRINCIPAL_LOCAL=1`.
- Ejecución en Windows y fuera de `NODE_ENV=production`.
- `SERVIDOR_PRINCIPAL_EQUIPO` igual al nombre real de este equipo.
- PostgreSQL en una dirección de loopback y el nombre de base igual a `SERVIDOR_PRINCIPAL_BASE` (`integra` en desarrollo).

No se añadió esta opción a `sedes-institucionales.json`, a Farmacia ni a los SQL de despliegue. No aparece en el catálogo usado por formularios de alta: sólo en la lista del login, mediante `?paraLogin=true`. No se utiliza su identificador virtual como propietario de datos.

El JWT contiene una marca firmada `alcanceDatos=global_local`. Cada solicitud comprueba también la configuración local; una cabecera, un parámetro de búsqueda o una modificación del almacenamiento del navegador no habilitan la vista. En producción el modo local no habilita la opción. El central requiere `INTEGRA_PERFIL_SERVIDOR=principal`, `SERVIDOR_PRINCIPAL_HABILITADO=1` y `SERVIDOR_PRINCIPAL_BASE` coincidente con su base. En sucursales permanece deshabilitado. Para deshabilitarla aquí, poner `SERVIDOR_PRINCIPAL_LOCAL=0` y reiniciar el backend.

Esta vista consulta **la base de este entorno**. No descarga datos de otros servidores ni implementa la sincronización offline pendiente.

## Validación

Prueba HTTP contra una copia de revisión: la sesión principal recuperó los conteos completos de los 186 modelos operativos y los 2.013 activos existentes. Santa Cruz mantuvo su filtro y no pudo abrir activos ajenos. Se comprobaron altas y edición desde el principal conservando la sede, bloqueo sin selección y con sede inválida, rechazo de modificaciones y referencias de otra sede y que una sesión ordinaria no pueda cambiar su alcance con una cabecera. También se rechazaron usuarios no administradores y tokens globales después de deshabilitar la opción o simular producción. La cantidad de establecimientos físicos quedó igual.

También se comprobó el cambio entre consulta global y consulta por sede en Personas y Activos, el bloqueo de detalles ajenos en una vista filtrada y el rechazo de cabeceras inválidas. Pasaron las pruebas de configuración por equipo/base y la compilación Angular de desarrollo, con las advertencias CommonJS existentes.

La prueba de integración se ejecuta sólo en una copia de revisión, con configuración temporal del proceso:

```text
cd backend
node scripts/probar-principal-local.js integra_revision_sedes_global_20261118
```
