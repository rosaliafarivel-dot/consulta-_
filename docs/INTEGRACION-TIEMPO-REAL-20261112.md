# Gestión de Planillas y Portal — implementación y validación

> Actualización del 13/11/2026: ver [correcciones y pruebas de confiabilidad](CONFIABILIDAD-PORTAL-PLANILLAS-20261113.md). Ese informe sustituye las limitaciones anteriores sobre autenticación demo, rectificaciones, pagos parciales y emisión de recibos.

Fecha: 12 de noviembre de 2026. Base: merge `51edcad`. Implementación en la rama `integracion/portal-y-planillas-20261111`. La publicación del código en GitHub es independiente del despliegue en un servidor; las verificaciones de este informe corresponden al entorno local.

## Funcionamiento implementado

Se conservaron las tres pestañas y el motor financiero. Ambos frontends utilizan el backend Express y PostgreSQL existentes; no se creó otra base de datos ni se exponen credenciales administrativas al navegador.

- La confirmación del Portal envía `presentar: true`, versión del borrador y clave de operación. La planilla, su presentación y el expediente documental se confirman en una transacción. Los reintentos no duplican expedientes. Los borradores permanecen separados del dashboard de pendientes y son consultables en Historial.
- La nómina, el COT-01 y la liquidación calculados se conservan como datos originales en `portalDatos` y en la copia del expediente. Se reutilizan los cálculos existentes de aportes, SMN, UFV y mora. Los códigos nuevos se generan en el servidor y se persisten; los históricos sin código conservan su ausencia, sin asignarles códigos ficticios.
- Las decisiones son responsabilidad exclusiva de Gestión. El Portal consulta el estado confirmado, fecha y motivo de rechazo; no recibe checklist, auditoría ni identidad interna del funcionario. No puede consultar otra empresa ni usar su token en APIs institucionales.
- Los originales presentados y sus detalles quedan protegidos por triggers. La revisión utiliza control de versión y decisiones inmutables. No se habilitó una rectificación automática de expedientes cerrados.
- La consulta histórica inicial se realiza al abrir la sesión del módulo. Conserva fechas originales, evita duplicados y no verifica documentos ni acredita pagos automáticamente. Los datos legados sin hora no se presentan como timestamps exactos.

## API y tiempo real

Rutas bajo `/api/portal-empleador`: autenticación, cambio de contraseña, autogeneración, declaración en línea, importación Excel, plantilla vacía, historial y consulta de trámite restringida a la empresa autenticada.

Rutas bajo `/api/cotizaciones/gestion-planillas`: sesión, empresas, declaraciones, búsqueda exacta, detalle, verificaciones, decisión, consulta de archivos históricos, auditoría y sincronización histórica. Se retiró `POST /:id/documentos`. `POST /:id/recibo` informa que el formato institucional está pendiente y no genera archivos.

Ambos espacios exponen `/eventos` (SSE autenticado) y `/cambios` (revisión confirmada). Los triggers actualizan una revisión por empresa dentro de la misma transacción de los datos. SSE comprueba esa revisión aproximadamente cada 1,5 segundos; el navegador vuelve a consultar el estado del servidor. No aplica escrituras a partir de notificaciones. Hay reconexión automática a los 3 segundos y consulta de respaldo cada 20 segundos. Los trabajos de red y temporizadores se ejecutan fuera de la zona de Angular.

Esta implementación soporta varias instancias porque la revisión reside en PostgreSQL. Un proxy de producción debe permitir conexiones SSE y desactivar su buffering. Si corta el canal, permanece la recuperación por consulta. La interfaz conserva cambios de revisión sin guardar y usa control de versión para evitar sobrescribir los de otro funcionario.

## Documentación, buscadores y presentación

- Se eliminaron selectores, botones y API de subida de archivos desde Gestión. Los checks funcionan con revisión presencial aunque no exista un archivo digital. Un fallo al guardar no deja el documento falsamente confirmado.
- Se mantienen los visores de archivos existentes. Los registros digitales nuevos del Portal se consultan como datos originales de COT-01, nómina y liquidación; no se inventan PDFs originales que el Portal no almacenaba.
- Los estados documentales distinguen pendiente, no presentado, observado, verificado y no aplicable. El resumen utiliza sólo los requisitos del expediente abierto. Cambiar de expediente limpia confirmación, motivo y observaciones anteriores.
- El buscador de empresas usa consultas limitadas al servidor con espera de 300 ms, razón social, NIT o patronal, selección con teclado/mouse, Escape y limpieza de selección. Se conservó la búsqueda exacta de códigos y los filtros de pendientes.
- Se aplicaron verdes, ámbar y rojos de las variables institucionales únicamente en los componentes de Gestión; checks grandes, indicadores legibles y contenedores con desplazamiento. Mora y rechazo tienen etiquetas distintas.
- La constancia institucional queda visible y deshabilitada hasta recibir el formato oficial. Las aprobaciones no generan números, sellos, firmas ni recibos provisionales. Los archivos y recibos históricos no se borraron.

## Base de datos y acceso patronal

Se aplicaron localmente dos migraciones aditivas:

1. `20261112090000_integracion_portal`: datos originales y hora de presentación, claves únicas, versión del borrador, accesos patronales con hash bcrypt, revisión de sincronización y estado documental faltante.
2. `20261112100000_proteger_presentacion`: protección del original y nómina presentada; código histórico nullable para no inventarlo.

No se ejecutó `db push`, no se borraron datos ni se modificaron decisiones reales para probar. La autenticación anterior aceptaba accesos de demostración y cambios de contraseña sin persistencia; se sustituyó por validación real, cambio obligatorio y revocación de tokens anteriores. La entrada acepta patronal o NIT exactos, nunca coincidencias parciales ni códigos derivados de ASUSS.

**Pendiente operativo real:** la base local tiene **0 accesos patronales habilitados**. No es posible iniciar sesión en el Portal con las claves de demostración anteriores. Deben proporcionarse los números patronales oficiales y habilitarse las empresas existentes. No se inventaron credenciales para aparentar que ese paso estaba completado.

Está disponible `backend/scripts/habilitar-acceso-portal.js`. Ejecutarlo desde `integra/`, pasando por entrada estándar un JSON privado con `empresaId`, `numeroPatronal` y `passwordInicial`. La contraseña inicial debe tener al menos 12 caracteres. El script no imprime la clave ni reemplaza cuentas existentes; exige cambio de contraseña al primer ingreso. No guardar ese JSON en Git ni incorporarlo a documentación pública. La resolución ASUSS no se usa como patronal.

Los datos ya existentes del padrón se conservan. Se eliminaron los fallbacks de empresas, trabajadores y salarios inventados en el flujo integrado; no se borraron registros históricos por suponer que eran ejemplos.

## Validación

- Backend: **125 pruebas aprobadas en 10 suites**, incluyendo PostgreSQL real en esquemas temporales independientes. Se ensayaron presentación desde la API real del Portal, montos coincidentes, reintentos simultáneos, inmutabilidad, aprobación/rechazo consultados desde el Portal, permisos, contraseña persistida, ausencia de adjuntos obligatorios y ausencia de emisión de recibos.
- Dos clientes SSE simultáneos verificaron presentación, decisión, desconexión y recuperación desde la revisión persistida. Las pruebas no dependieron de eventos simulados.
- Interfaz: **27 pruebas aprobadas en Edge** para cada ancho 1366, 768 y 390. Incluyen navegación, contención de ancho, filtros, ausencia de cargas, check ante fallo de red, selección por teclado y limpieza de motivos entre expedientes.
- Compilación de producción y ESLint de Gestión, servicio de tiempo real e interceptor: correctos. Persisten avisos de presupuestos de estilos y dependencias CommonJS del proyecto.
- Servicios locales: PostgreSQL 5433, API 3011, frontend 4211. Se comprobó respuesta 200 en salud de API y en ambas rutas del frontend.

Las pruebas de API usan identidades y empresas de prueba sólo dentro de esquemas efímeros, que se eliminan al finalizar; no son cuentas productivas. Para liquidaciones de integración se usan fechas que no requieren UFV de mora y el motor financiero real; la disponibilidad de UFV oficiales tiene sus pruebas separadas existentes. No se insertaron valores UFV ficticios en la base real.

No se realizó una revisión visual manual completa de dos sesiones de usuario, una prueba de carga de producción ni una auditoría de todos los módulos clínicos. Tampoco se habilitó infraestructura remota: la comprobación corresponde al entorno local y a los módulos afectados. El proveedor BCB, TLS/proxy, copias de seguridad productivas y provisión de accesos reales siguen siendo requisitos de operación.

## Archivos afectados

El listado siguiente se obtiene del estado de Git al cerrar este trabajo. Incluye implementación, migraciones, pruebas y documentación; los respaldos y logs de `.local/` permanecen ignorados.

```text
 M backend/prisma/schema.prisma
 M backend/src/middleware/auth-jwt.js
 M backend/src/modules/cotizaciones/cotizaciones.controller.js
 M backend/src/modules/cotizaciones/cotizaciones.routes.js
 M backend/src/modules/cotizaciones/cotizaciones.routes.test.js
 M backend/src/modules/cotizaciones/cotizaciones.service.js
 M backend/src/modules/cotizaciones/cotizaciones.service.test.js
 M backend/src/modules/gestion-planillas/gestion.integration.test.js
 M backend/src/modules/gestion-planillas/gestion.routes.js
 M backend/src/modules/gestion-planillas/gestion.service.js
 M backend/src/modules/gestion-planillas/recepcion.js
 M backend/src/modules/gestion-planillas/recibo.js
 M backend/src/modules/gestion-planillas/reglas.js
 M backend/src/modules/gestion-planillas/reglas.test.js
 M integra/src/app/core/interceptors/jwt.interceptor.ts
 M integra/src/app/core/services/cotizaciones.service.ts
 M integra/src/app/features/cotizaciones/planillas/gestion-planillas.model.ts
 M integra/src/app/features/cotizaciones/planillas/gestion-planillas.service.ts
 M integra/src/app/features/cotizaciones/planillas/planillas.page.html
 M integra/src/app/features/cotizaciones/planillas/planillas.page.scss
 M integra/src/app/features/cotizaciones/planillas/planillas.page.spec.ts
 M integra/src/app/features/cotizaciones/planillas/planillas.page.ts
 M integra/src/app/features/cotizaciones/planillas/seguimiento-planillas.component.html
 M integra/src/app/features/cotizaciones/planillas/seguimiento-planillas.component.scss
 M integra/src/app/features/cotizaciones/planillas/seguimiento-planillas.component.ts
 M integra/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.html
 M integra/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.spec.ts
 M integra/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.ts
?? backend/prisma/migrations/20261112090000_integracion_portal/migration.sql
?? backend/prisma/migrations/20261112100000_proteger_presentacion/migration.sql
?? backend/scripts/habilitar-acceso-portal.js
?? backend/src/modules/gestion-planillas/acceso-portal.js
?? backend/src/modules/gestion-planillas/base-pruebas.js
?? backend/src/modules/gestion-planillas/historial-fuentes.js
?? backend/src/modules/gestion-planillas/plantilla-portal.js
?? backend/src/modules/gestion-planillas/portal-integracion.service.js
?? backend/src/modules/gestion-planillas/portal.integracion.test.js
?? backend/src/modules/gestion-planillas/tiempo-real.js
?? docs/INTEGRACION-TIEMPO-REAL-20261112.md
?? integra/src/app/core/services/tiempo-real-planillas.service.ts
?? package-lock.json
```
