# Integración local de GitHub — 11 de noviembre de 2026

La fusión conserva la remodelación local de Gestión de Planillas e incorpora los siete commits remotos disponibles al ejecutar `git fetch origin`. Las comprobaciones de código, pruebas y compilación finalizaron correctamente. No se publicó ningún cambio en GitHub.

## 1. Estado original y remoto

- Repositorio único: `PortEmpleador`; incluye `backend/` e `integra/`. Los dos módulos pertenecen al mismo repositorio.
- Rama original: `main`, seguimiento `origin/main`.
- Commit original: `b6012d07fb99cf21022dd67e069cac0217c74fb0`.
- Remoto: `https://github.com/Vlacks77/integra-csc-desarrollo.git`.
- Había 27 archivos modificados, nuevos o eliminados correspondientes al trabajo local, sin confirmar. Antes del respaldo, `main` coincidía con la referencia remota almacenada.

## 2. Respaldo y recuperación

Se verificó el respaldo antes del fetch:

- Rama: `respaldo/gestion-planillas-20261111`.
- Commit: `a765b4f8abefb580ffa525575e78dcec1c263695`.
- Mensaje: `respaldo: conservar remodelacion local de Gestion de Planillas antes de integrar GitHub`.
- Copia privada adicional: `.local/respaldo-integracion-20261112T033719/` en la raíz del repositorio. El nombre utiliza fecha UTC.
- Contenido: `archivos/` con los archivos originales, `cambios.patch` y `manifest.json` con rutas y huellas SHA-256. Las eliminaciones también están registradas. Se comparó el contenido normalizado de los 27 archivos contra el índice antes del commit.
- Se conservaron fuera del commit `backend/.env`, ambos `integra/src/environments/environment*.ts` y `.local/config.json`. Sus cuatro huellas siguen coincidiendo; no se copiaron sus valores al respaldo ni al informe.

Para recuperar el código anterior sin sobrescribir la integración, ejecutar desde `integra/`, con el árbol de trabajo limpio:

```powershell
git switch -c recuperacion/gestion-planillas-20261111 respaldo/gestion-planillas-20261111
```

Para volver a la integración:

```powershell
git switch integracion/portal-y-planillas-20261111
```

La recuperación de rama restaura código, no revierte la base de datos. La integración no aplicó cambios de esquema a los datos reales.

## 3. Commits incorporados

| Commit | Cambio remoto |
|---|---|
| `5b195fe` | Logo CSCyRA, autollenado desde Afiliaciones, grilla MinTrabajo de 24 columnas y flujo de cuatro pasos. |
| `cb44fbd` | Retiro del antiguo módulo de recibos/tesorería, desacoplamiento de seguimiento y pruebas de bloqueo de rutas retiradas. |
| `b1f9735` | Logotipo oficial en FORM. COT. 01 y hoja de mora. |
| `14ef4aa` | Retiro de la declaración manual en Gestión de Planillas. |
| `0e58c1d` | Retiro del pago manual en la matriz de mora. |
| `1a4260c` | Botón Atrás desde actualización de contraseña hacia login. |
| `0b6a805` | Menú inicial del Portal después del inicio de sesión. |

## 4. Método y conflictos

Se creó `integracion/portal-y-planillas-20261111` desde el commit de respaldo y se ejecutó `git merge --no-ff --no-commit --no-overwrite-ignore origin/main`. La fusión conserva ambos historiales; no se utilizó pull, rebase ni sustitución global por una de las versiones.

Hubo cinco conflictos:

| Archivo | Resolución |
|---|---|
| `backend/prisma/schema.prisma` | Se retiró la relación antigua `recibosAporte` y los modelos antiguos retirados por GitHub, conservando `declaracionesGestion` y los seis modelos documentales locales. |
| `integra/src/app/features/cotizaciones/planillas/planillas.page.ts` | Se conservaron los controladores locales. Las modificaciones remotas retiraban declaración manual y tesorería, funcionalidades ya ausentes en la remodelación local. |
| `integra/src/app/features/cotizaciones/planillas/planillas.page.html` | Se conservaron las tres pestañas y todos los controles locales; se verificó la compatibilidad con los retiros remotos. |
| `integra/src/app/features/cotizaciones/planillas/planillas.page.scss` | Se conservaron los estilos de la interfaz local y su adaptación a pantalla. |
| `integra/src/app/features/cotizaciones/planillas/planillas.page.spec.ts` | Se conservaron las pruebas locales y se incorporó la intención de la prueba remota: ausencia de declaración manual/tesorería y navegación entre las tres pestañas locales. |

El router compartido se fusionó automáticamente: conserva `/gestion-planillas` y retira los endpoints antiguos indicados por GitHub. No quedan conflictos ni marcadores de fusión.

## 5. Conservación y compatibilidad

De las 27 rutas del respaldo, 24 conservan exactamente el contenido Git o la ausencia original. Las tres diferencias justificadas son el esquema combinado, el router compartido y la prueba de regresión ampliada. Los componentes, modelos, servicios, migración documental, recibos nuevos y documentación local siguen presentes.

Se mantienen las pestañas Seguimiento de Planillas, Búsqueda General de Declaratoria e Historial de Empresa; las tres tarjetas, búsqueda y filtros combinados, paginación, documentos y verificaciones manuales, aprobación/rechazo, permisos de servidor, decisiones inmutables y reimpresión del mismo recibo.

Se compararon con GitHub los 12 archivos del directorio Portal del Empleador y el nuevo logotipo: los 13 coinciden exactamente con `origin/main`. Se incorporaron también los cambios compatibles de Matriz, modelos y servicios compartidos. Los recibos documentales nuevos (`ReciboGestion`) son independientes de los antiguos `ReciboAporte` y `ReciboOficialCaja` retirados por el remoto.

El adaptador local sigue leyendo `PlanillaSalarios`, `Empresa`, detalles y liquidaciones, preservando identificadores, CUT registrado en observaciones e importes decimales. Los nuevos campos de nómina del Portal no eliminan los campos requeridos por Gestión. El adaptador conserva el total de `LIQUIDACION_PORTAL` y detecta discrepancias con la liquidación persistida. No se alteraron las reglas de negocio.

## 6. Validaciones realizadas

| Comprobación | Resultado |
|---|---|
| Prisma `validate` | Esquema válido. |
| Prisma `generate` | Cliente generado correctamente, sin ejecutar migraciones ni `db push`. Windows requirió detener el servidor que mantenía la DLL abierta; luego se reinició. |
| Jest: Gestión, Cotizaciones, Planillas y liquidación del Portal | 9 suites, **116 pruebas aprobadas**. Incluye las pruebas PostgreSQL de Gestión habilitadas con `GESTION_INTEGRATION=1`, en un esquema temporal aislado y eliminado al terminar. |
| Angular/Karma: `src/app/features/cotizaciones/**/*.spec.ts` | **24 pruebas aprobadas**, ejecutadas en Microsoft Edge 157 headless, ancho 1366. Incluye Portal, Matriz y Gestión. |
| ESLint: TypeScript y HTML de Gestión de Planillas | Sin errores; aviso de deprecación del formato de configuración existente. |
| `npm.cmd run build -- --progress=false` | Compilación de producción correcta. Hash de build `10954863dc9eff02`. |
| `git diff --cached --check` | Sin errores de espacios ni marcadores de conflicto. |
| Comprobación HTTP local | Respuesta 200 en `/api/health` (3011), `/portal-empleador` y `/cotizaciones/planillas` (4211). No sustituye una revisión visual manual. |

Los logs completos permanecen ignorados en `.local/integracion-backend-test.log`, `.local/integracion-frontend-test.log` e `.local/integracion-build.log`.

No se reinstalaron ni actualizaron dependencias. Se conservó `pdf-lib` del trabajo local. No se ejecutaron decisiones ni pagos sobre expedientes reales como parte de esta integración.

## 7. Límites y pendientes conocidos

- **Transición entre módulos:** el Portal existente guarda la predeclaración digital como `BORRADOR`; Gestión incorpora sólo registros `PRESENTADA`, `OBSERVADA`, `APROBADA` o `RECHAZADA`. Por tanto, una predeclaración nueva no aparece automáticamente como expediente presentado. Esta diferencia ya existía antes de la fusión. Resolver el paso formal de presentación y envío de documentos requiere una decisión funcional; no se convirtió silenciosamente un borrador en declaración presentada.
- La recepción de archivos originales mediante una futura API sigue siendo un contrato interno, no un endpoint público nuevo. Los registros legados sin archivos siguen requiriendo documentación y revisión; no se inventa acreditación bancaria ni código patronal.
- La compilación informa presupuestos de estilos superados por tres hojas del Portal (`documents`, `forms` y `page`) y dependencias CommonJS; son avisos, no errores de compilación. No se cambió el diseño remoto para ocultarlos.
- Los modelos antiguos de recibos ya no forman parte del cliente Prisma, pero sus tablas físicas se conservaron. Una futura limpieza de esas tablas requiere su propia revisión de datos; no debe confundirse esta fusión con una autorización para eliminarlas.
- Las pruebas en Edge fueron automatizadas; no se realizó una revisión visual manual completa ni se afirma haber validado en producción.

## 8. Estado final

Rama de integración: `integracion/portal-y-planillas-20261111`. El commit de fusión tiene como padres el respaldo local y `origin/main` (`0b6a805`). `main` y la rama de respaldo se conservan. El hash final de fusión se obtiene con `git rev-parse HEAD` en la rama de integración.

No se ejecutó `git push`, no se modificó configuración global de Git, no se borraron ramas ni se reescribió historial remoto.

## 9. Archivos afectados respecto al respaldo

La lista siguiente incluye los cambios remotos incorporados y la prueba combinada. Los archivos locales conservados sin cambios no aparecen en este diff. `M`: modificado; `A`: añadido; `D`: retirado por los commits remotos. Las retiradas pertenecen al módulo antiguo, no al módulo documental local.

```text
M	backend/prisma/schema.prisma
M	backend/src/app.js
M	backend/src/modules/cotizaciones/cotizaciones.routes.js
M	backend/src/modules/cotizaciones/cotizaciones.routes.test.js
M	backend/src/modules/cotizaciones/cotizaciones.service.js
M	backend/src/modules/cotizaciones/cotizaciones.service.test.js
D	backend/src/modules/cotizaciones/recibos.controller.js
D	backend/src/modules/cotizaciones/recibos.service.js
M	backend/src/modules/cotizaciones/seguimiento-planillas.routes.test.js
M	backend/src/modules/cotizaciones/seguimiento-planillas.service.js
M	backend/src/modules/cotizaciones/seguimiento-planillas.service.test.js
D	backend/src/modules/recibos/recibos.routes.js
D	backend/src/modules/tesoreria/tesoreria.routes.js
M	integra/src/app/core/models/cotizaciones.model.ts
M	integra/src/app/core/services/cotizaciones.service.ts
M	integra/src/app/features/cotizaciones/cotizaciones.module.ts
M	integra/src/app/features/cotizaciones/matriz/matriz.page.html
A	integra/src/app/features/cotizaciones/matriz/matriz.page.spec.ts
M	integra/src/app/features/cotizaciones/matriz/matriz.page.ts
M	integra/src/app/features/cotizaciones/planillas/planillas.page.spec.ts
M	integra/src/app/features/cotizaciones/portal-empleador/portal-empleador.documents.scss
M	integra/src/app/features/cotizaciones/portal-empleador/portal-empleador.forms.scss
M	integra/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.html
M	integra/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.scss
M	integra/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.spec.ts
M	integra/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.ts
M	integra/src/app/features/cotizaciones/portal-empleador/portal-empleador.responsive.scss
D	integra/src/app/features/cotizaciones/recibos/recibos.page.html
D	integra/src/app/features/cotizaciones/recibos/recibos.page.scss
D	integra/src/app/features/cotizaciones/recibos/recibos.page.ts
A	integra/src/assets/icon/logo-cscra.png
M	integra/src/global.scss
A	docs/INTEGRACION-GITHUB-20261111.md
```
