# Afiliados separados por sede

Actualización posterior: el catálogo principal contiene 16 sedes al incorporar Policlínico El Alto. Para extender el filtro a todos los datos operativos y aplicar la nueva migración, seguir también `TODOS-LOS-MODULOS.md`.

Requiere el backend y el frontend nuevos, además de datos clasificados. El catálogo de sedes por sí solo no aplica el filtro.

## Aplicar en producción principal

Después del respaldo y durante una ventana con el backend detenido:

1. Ejecutar completo `01_principal_y_desarrollo.sql` actualizado en Query Tool de la base correcta para tener las 15 sedes activas.
2. Ejecutar completo `03_afiliados_por_sede.sql` en la misma base. Crea las columnas de sede, asigna registros antiguos y muestra un resumen. Si falla, ejecutar `ROLLBACK;` y revisar el mensaje antes de continuar.
3. Publicar el código actualizado del backend. Desde `backend`, ejecutar `npx prisma migrate deploy` y `npx prisma generate`. La nueva migración admite que la estructura se haya creado con el SQL de pgAdmin; Prisma registra la migración sin duplicar columnas. Revisar antes que no existan otras migraciones pendientes inesperadas.
4. Compilar y publicar el frontend actualizado por el procedimiento habitual. Reiniciar el backend.
5. Cerrar sesión, recargar INTEGRA e ingresar eligiendo una sede. Los tokens anteriores no contienen sede y deben renovarse.

En desarrollo Windows ya se aplicaron el catálogo, la migración y la clasificación, después de crear un respaldo PostgreSQL en `backend/backups`. Reiniciar el backend de desarrollo y volver a ingresar. La configuración `.env` y las credenciales no cambiaron. No se accedió a producción.

## Reglas de clasificación autorizadas

- Se compara la regional escrita con equivalencias explícitas, ignorando tildes y separadores. La Paz corresponde a Regional La Paz/Sopocachi; Hospital/Obrajes a hospital. Tarija y Yacuiba permanecen separados, al igual que Beni/Riberalta y Potosí/Uyuni.
- Se usa la afiliación con regional no vacía más reciente, priorizando la vigente.
- Un beneficiario sin regional reconocida hereda la sede del titular vigente cuando no hay titulares de sedes distintas.
- Sin regional, o con un texto no reconocido, se asigna Oficina Nacional. El SQL muestra los textos no reconocidos para revisión.
- Se conservan las asignaciones de sede existentes. Repetir el script no las sobrescribe ni duplica su auditoría.
- Los vínculos familiares cuyos integrantes quedan en sedes distintas se cuentan para revisión. No se muestran cruzados entre sesiones de sedes diferentes ni se trasladan personas automáticamente para resolverlos.

La asignación queda auditada en `auditoria_afiliacion`. El alcance se basa en `personas.per_establecimiento_id`; cambiar el texto de regional de una afiliación no traslada al afiliado. No se implementó todavía un formulario de traslado entre sedes.

## Qué protege el cambio

La sede queda firmada en el JWT; el servidor no toma el alcance de un parámetro enviado al listar. Se filtran personas y los registros que se vinculan a ellas por relaciones Prisma: búsquedas, conteos, detalles, ediciones, fotos, afiliaciones, vínculos, saneamiento, padrón y sus registros vinculados. También se filtran las colecciones anidadas para evitar exponer datos de otras sedes desde una entidad compartida.

Los adjuntos identificados como documentos de afiliación verifican acceso a su entidad antes de listarse, descargarse o eliminarse. El listado genérico de archivos no expone adjuntos de afiliación sin indicar un registro autorizado. Scripts administrativos que no pasan por HTTP no usan el filtro automático: deben indicar su alcance explícitamente.

Las cuentas administrativas usan igualmente la sede seleccionada; no tienen una excepción de lectura global del padrón. Se conserva la posibilidad existente de elegir una sede activa al ingresar. Este cambio no introduce permisos nuevos por usuario y sucursal. Empresas y otros catálogos institucionales compartidos permanecen compartidos. No constituye un aislamiento completo de todos los módulos ni de la base física del hospital.

**Hospital:** aplicar las migraciones de estructura mediante Prisma y usar `02_solo_hospital.sql` para su catálogo. No ejecutar `03_afiliados_por_sede.sql` sobre el perfil de sede única: la clasificación histórica está diseñada para principal/desarrollo con las 15 sedes. Los nuevos afiliados toman la sede hospitalaria de su sesión. La extracción exclusiva de históricos y la sincronización siguen pendientes.

## Resultado en desarrollo y comprobaciones

Se clasificaron 110 personas: 87 quedaron en Oficina Nacional y 23 en las regionales reconocidas. Se conservaron identidades y cuentas. Nueve vínculos familiares vigentes entre sedes distintas quedan señalados para revisar. No se publican cruzados en el módulo.

Pasaron 125 pruebas existentes de personas, afiliaciones, relaciones, bajas y contexto; pasó la nueva prueba de equivalencias. Las pruebas HTTP con PostgreSQL real en la copia comprobaron sesiones de Hospital y Tarija, alta automática, filtros, conteos, acceso directo por ID, ediciones, auditoría, acreditación, fotos, adjuntos y colecciones anidadas. Las pruebas de clasificación comprobaron herencia del titular, textos desconocidos y conservación de asignaciones existentes. El frontend compiló correctamente en configuración de desarrollo, con advertencias de dependencias CommonJS.

La suite general del backend terminó con 770 pruebas aprobadas y 39 fallidas en 10 suites de otros módulos (Activos, Almacenes, Historia Clínica, Internación y navegación). Entre los fallos aparecen mocks que no incluyen `usuarioZona` o `bitacoraAlmacen`. No se modificaron esos módulos para resolver fallos ajenos al cambio.

Pruebas de integración, únicamente en una base de revisión:

```powershell
cd backend
node scripts/probar-aislamiento-afiliacion.js integra_revision_sedes_20261118
node scripts/probar-clasificacion-afiliados.js integra_revision_sedes_20261118 'C:/Program Files/PostgreSQL/18/bin'
```

Para regenerar el SQL tras cambiar las equivalencias:

```powershell
node backend/scripts/generar-sql-afiliados-sede.js
```
