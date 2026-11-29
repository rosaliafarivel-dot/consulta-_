# Aplicación desde pgAdmin 4

La opción **Servidor principal** del login es virtual y no se agrega con estos
SQL de catálogo. La alternativa `06_activar_servidor_principal.sql` configura
la activación del central y requiere desplegar el backend que la lee al arrancar.
Para habilitarla en el central Linux de producción hay que desplegar el
código actualizado y configurar el backend según
`SERVIDOR-PRINCIPAL-PRODUCCION.md`.

Para cargar todas las sedes y limpiar previamente el catálogo anterior, usar el
archivo autocontenido `06_principal_limpiar_y_cargar_sedes.sql` siguiendo
`LIMPIAR-Y-CARGAR-PRINCIPAL.md`. Borra entradas no oficiales sin referencias y
conserva inactivas las utilizadas; no borra en cascada datos relacionados.

## Qué archivo corresponde a cada servidor

| Entorno | Archivo | Resultado en los catálogos activos |
| --- | --- | --- |
| Principal de producción | `01_principal_y_desarrollo.sql` | Las 16 sedes, incluido Policlínico El Alto |
| Desarrollo Windows | `01_principal_y_desarrollo.sql` | Las mismas 16 sedes |
| Hospital de Obrajes | `02_solo_hospital.sql` | Solo el hospital de segundo nivel de Obrajes |

Estos archivos son independientes; no es necesario ejecutar primero el de principal en el hospital. No ejecutar `02_solo_hospital.sql` en producción principal ni en desarrollo. No copiar la base de revisión local encima de producción.

El listado ampliado incluye además Oficina Regional La Paz (Calle Gil Tapia Rada N° 2c, dirección proporcionada por el usuario), Oficina Yacuiba en Tarija, Regional Riberalta en Beni y Policonsultorio Uyuni en Potosí. Oficina Nacional, Sopocachi y Oficina Regional La Paz se mantienen como entradas distintas según lo solicitado. Las direcciones o teléfonos no proporcionados quedan pendientes, sin inventarlos.

Si ya se ejecutó la versión anterior de 11 sedes, volver a ejecutar el archivo actualizado `01_principal_y_desarrollo.sql`: conserva las coincidencias existentes y agrega las cuatro nuevas. El SQL hospitalario mantiene una sola sede activa y no incorpora estas oficinas.

## Pasos

1. En pgAdmin, seleccionar la conexión del servidor principal y su base INTEGRA. Hacer clic derecho en la base → **Backup**, formato **Custom**, y guardar el respaldo. Comprobar que terminó correctamente.
2. Abrir **Query Tool** de esa misma base. Confirmar el destino con:

   ```sql
   SELECT current_database(), inet_server_addr(), inet_server_port();
   ```

3. Abrir `01_principal_y_desarrollo.sql` en Query Tool y ejecutar **todo el archivo** (F5, sin seleccionar solo una parte). Debe terminar sin errores y mostrar 16 establecimientos y 16 sucursales activos. El archivo incluye su propia transacción y `COMMIT`.
4. Si aparece cualquier error, ejecutar `ROLLBACK;` y conservar el mensaje para revisión. No continuar ejecutando fragmentos ni cambiar IDs a mano. Si se informa un catálogo ambiguo, revisar las filas duplicadas antes de reintentar.
5. Cerrar sesión en INTEGRA y recargar la página para renovar la lista en memoria. No se necesita reiniciar el backend por estos cambios de datos.
6. Repetir los mismos pasos en la conexión **de desarrollo**, usando el mismo archivo `01_principal_y_desarrollo.sql`.
7. En la conexión independiente del **hospital**, respaldar y comprobar el destino de la misma manera; ejecutar únicamente `02_solo_hospital.sql`. Resultado esperado: un establecimiento y una sucursal activos, ambos de Obrajes.

## Alcance y datos conservados

Los archivos reconocen sedes por nombre y departamento, conservan los IDs reconocidos y rechazan coincidencias ambiguas. No usan los IDs de la copia local como si fueran los de producción. Se pueden repetir para restaurar el catálogo activo de cada perfil sin duplicar las sedes que ya reconocen.

Las sedes y departamentos de farmacia que no pertenecen al perfil quedan **inactivos**. Sus filas históricas, usuarios, permisos, pacientes, reservas y movimientos permanecen en la base. Los campos de dirección/teléfono vacíos en el listado no reemplazan datos existentes. Se representan las sedes tanto en establecimientos como en sucursales de farmacia; debe revisarse esa equivalencia según la operación institucional.

La limpieza física de sucursales de prueba que se realizó en la copia local no se incluye en estos SQL de despliegue. Evita borrar reportes o dejar perfiles sin asignación en producción sin revisar sus dependencias específicas.

**El archivo del hospital limita el catálogo activo; no produce aislamiento de datos.** Si su base contiene pacientes o reportes de otras sedes, permanecerán allí y podrían seguir siendo accesibles. La extracción exclusiva de datos y las restricciones por sede del backend están pendientes. No utilizar este archivo como garantía de que una copia completa de producción puede entregarse al hospital.

Tampoco habilitan sincronización entre servidores. El intercambio sin conexión, con edición desde ambos extremos y resolución de conflictos, es un trabajo adicional pendiente.

## Selección automática al ingresar

Se actualizó el frontend para que, cuando el backend devuelva exactamente un establecimiento activo, el login lo seleccione automáticamente. Para ver esta mejora en el hospital hay que compilar y desplegar el frontend actualizado mediante el procedimiento habitual; ejecutar SQL por sí solo no actualiza el código publicado. Principal y desarrollo conservan el selector con todas las sedes activas.

## Comprobación posterior

La separación operativa de todos los módulos está en [TODOS-LOS-MODULOS.md](TODOS-LOS-MODULOS.md) y requiere además `04_sedes_todos_modulos.sql` junto con el backend actualizado. El catálogo ampliado incluye El Alto para conservar su zona de activos.

Para el filtro de afiliados por sede, seguir además [AFILIADOS-POR-SEDE.md](AFILIADOS-POR-SEDE.md). Requiere desplegar backend y frontend, clasificar datos con `03_afiliados_por_sede.sql` y renovar las sesiones. Los SQL de catálogo por sí solos no activan ese filtro.

```sql
SELECT stb_id, stb_nombre, stb_estado
FROM public.establecimientos WHERE stb_estado = 'activo' ORDER BY stb_nombre;

SELECT fds_id, fds_nombre, fds_activo
FROM public.farmadoc_sucursales WHERE fds_activo ORDER BY fds_nombre;
```

Para regenerar los SQL después de actualizar el listado institucional, ejecutar desde la raíz del repositorio:

```powershell
node backend/scripts/generar-sql-sedes.js
```

No ejecutar los seeds de ejemplo sobre las bases institucionales, ya que vuelven a insertar sedes de prueba.
