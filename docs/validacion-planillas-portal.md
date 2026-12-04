# Validación de planillas salariales

La herramienta está en Inicio, junto a Notaría, y en el menú superior del Portal del Empleador. El listado de **Borradores de validación** también aparece en Mis declaraciones. El validador comparte el mismo comportamiento para empresas públicas y privadas.

## Alcance y fuentes

El Portal exige la credencial patronal vigente y obtiene `empresaId`, número patronal y clasificación desde la sesión autenticada. La ficha de Afiliaciones es la propietaria de `empresas.mpr_tipo_empleador`. Ningún valor del Excel controla la empresa, el segmento o el permiso para acceder al borrador.

El adaptador de Afiliaciones consulta en bloque las relaciones `Afiliacion.empleadorId` y `Afiliacion.personaId`. Considera el solape del período con las fechas de alta y fin. Los trámites de baja de titulares cierran la afiliación con el último día trabajado. Una relación cerrada puede ser válida para un mes pasado. Una fecha de cierre ausente en un registro histórico, un patronal incompatible y una identidad ambigua generan observaciones de regularización. Los registros institucionales pendientes de activación carecen de afiliación válida para esta herramienta. Los antecedentes sin historial suficiente requieren evidencia institucional antes de validar.

La identidad se compara por tipo, número y complemento. Los nombres y apellidos se cotejan individualmente. Se aceptan diferencias de mayúsculas, espacios y acentos agudos sobre vocales. Una similitud por distancia de edición solo cambia la descripción del error. La conciliación también recorre el padrón verificado y detecta cada afiliado omitido. Para documentos sin afiliación verificable se devuelve un mensaje uniforme que protege la existencia y los datos de terceros.

## Operación

1. Seleccione período y descargue la plantilla del validador. El checkout vigente ya retiró la importación OVT del Portal. Esta plantilla XLSX utiliza los campos salariales de la planilla vigente y columnas de identidad separadas.
2. Cargue un XLSX de hasta 5 MB y 5.000 registros. El documento y complemento deben guardarse como texto. Los días pagados y el haber básico son obligatorios. Los demás componentes salariales admiten celdas vacías. Se rechazan archivos corruptos, macros, vínculos externos y celdas activas. El archivo queda en un borrador con su identificador, período, versión, huella y hora de validación.
3. Revise los indicadores, observaciones y registros validados. La tabla indica la hoja, fila y celda de origen cuando corresponda. La búsqueda, los filtros y la paginación operan en la API. Un registro puede tener varias observaciones.
4. Corrija el borrador en pantalla o descargue un Excel de subsanación para las filas con campos editables. Las omisiones verificadas solo admiten completar salarios. Una fila errónea puede retirarse mediante confirmación explícita. La conciliación vuelve a detectar cualquier omisión resultante.
5. Envíe todas o algunas de las filas observadas. El Excel de subsanación lleva el identificador de borrador, versión, período y referencias de las observaciones. El servidor verifica esos valores y conserva las filas no editadas. Cualquier cambio aplica de forma atómica. Un Excel de versión anterior devuelve un conflicto.
6. Use **Validar nuevamente** para consultar Afiliaciones de forma integral. El Portal también vuelve a verificar un borrador validado al retomarlo. La validación es informativa y queda asociada al momento de la consulta.

El estado Validada requiere cero observaciones. Los estados Borrador, En validación y En subsanación forman parte de la operación y su trazabilidad. Los resultados persistidos se muestran como Observada, Pendiente de regularización o Validada. El historial recoge la carga, resultados, descargas, correcciones, bajas de filas y revalidaciones. El actor es la cuenta patronal que existe en el modelo actual.

## Implementación

| Archivo o grupo | Responsabilidad |
|---|---|
| `backend/src/modules/validacion-planillas/excel.js` | Validación de contenedor, estructura, límites, lectura literal y generación de XLSX |
| `backend/src/modules/validacion-planillas/afiliaciones.js` | Consulta institucional de empresa y período |
| `backend/src/modules/validacion-planillas/conciliacion.js` | Validaciones por celda e identidad, detección de duplicados y conciliación bidireccional |
| `backend/src/modules/validacion-planillas/borradores.js` | Persistencia, auditoría, versionado, corrección y consultas paginadas |
| `backend/src/modules/validacion-planillas/routes.js`, `cotizaciones.routes.js` y `app.js` | Rutas patronales, límites y protección de datos en logs |
| `backend/prisma/schema.prisma` y `20261203220000_portal_planilla_validacion` | Tablas nuevas de borrador y auditoría, sin cambios en tablas de afiliación ni registros de aportes |
| `backend/package.json` y `package-lock.json` | Declaran el lector ZIP ya presente en el árbol de dependencias |
| `validacion-planillas.component.*` y `validacion-planillas.service.ts` | Pantalla, modelo de datos, borradores, carga, descarga y subsanación |
| `portal-empleador.page.*`, `portal-empleador.material.scss` y `portal-empleador.module.ts` | Accesos, estilos, navegación y registro del componente |
| `conciliacion.test.js` y `backend/scripts/qa-validacion-planillas.cjs` | Pruebas del motor y generación de escenarios sintéticos con la API real |

El prefijo de API es `/api/portal-empleador/validacion-planillas`. Las rutas heredan la autenticación y el alcance del Portal. El listado requiere el patronal de la sesión. La lectura del archivo original queda reservada al almacenamiento de auditoría.

| Método | Ruta | Función |
|---|---|---|
| GET | `/plantilla` | Descargar formato de carga |
| GET | `/campos` | Obtener catálogo de columnas |
| GET | `/` | Listar borradores propios |
| POST | `/` | Procesar XLSX y crear borrador |
| GET | `/:id` | Consultar ficha y resumen |
| GET | `/:id/resultados` | Consultar observaciones, registros o historial |
| GET / PATCH | `/:id/registros/:registroId` | Consultar y corregir campos autorizados, o retirar una fila |
| GET / POST | `/:id/subsanacion` | Descargar y cargar subsanación parcial |
| POST | `/:id/revalidar` | Verificar nuevamente todo el borrador |

## Integraciones futuras

La declaración vigente llama a sus rutas actuales. Para hacer obligatoria esta etapa, vincule el borrador y la versión al período en la entrada de verificación de Cotizaciones. Compruebe empresa, número patronal y conjunto de filas en el servidor. Ejecute la conciliación con el padrón vigente del período antes de emitir o presentar, dentro del mismo límite transaccional de la operación. Habilite esa política solo mediante un cambio autorizado. Si el segmento necesita reglas diferenciadas, seleccione dichas reglas con el contexto autenticado al evaluar el borrador.

Para incorporar identificación nacional, implemente el proveedor en la capa de identidad existente en `backend/src/modules/validacion-identidad`. Inyecte su verificación como una etapa posterior a la coincidencia institucional. Separe la aprobación de identidad de la vigencia de afiliación. Un proveedor requerido que no responda deja al trabajador pendiente de verificación. El validador actual usa exclusivamente fuentes locales de INTEGRA.

## Pruebas y archivos reproducibles

El script de QA requiere una instancia local con la migración instalada, la base de demostración `integra_portal_qa_segmentacion` y el seed `npm run seed:portal-segmentacion`. Ejecutar `node scripts/qa-validacion-planillas.cjs` desde `backend/` produce el ZIP y un archivo de resultados esperados en `.local/validacion-planillas-qa/`. Los Excel de subsanación dependen de la versión y del borrador creado por la prueba. Para otros borradores, genere el Excel desde la vista activa. El script devuelve al estado anterior las afiliaciones ficticias que cambia para probar datos históricos.

| Tipo | Patronal | Contraseña QA |
|---|---|---|
| Pública | `900-01-9802` | `configuración local QA` |
| Privada | `900-01-9803` | `configuración local QA` |

La migración se aplicó y registró en la base QA local. Se ejecutaron 33 pruebas de API y del motor y las 47 pruebas aisladas del Portal. Pasaron las compilaciones de desarrollo y producción. La compilación de producción emitió advertencias de tamaño de estilos y dependencias CommonJS. La suite global de Angular tiene errores previos en las pruebas de carnets, por lo que esta verificación se acotó al Portal.

Se recorrió la interfaz real en Edge. La prueba pública cubrió acceso desde Inicio, carga, observaciones, descarga de subsanación, corrección individual, historial y recuperación del borrador al volver a iniciar sesión. La prueba privada cubrió acceso desde el menú superior, validación en móvil con tema oscuro y vuelta a Nueva declaración. La API se probó con los escenarios Excel del ZIP, incluido el aislamiento entre patronales, la planilla de 2.000 registros, la concurrencia por versión y la revalidación tras un cambio histórico. Se comparó el número de declaraciones y planillas antes y después de esas operaciones.
