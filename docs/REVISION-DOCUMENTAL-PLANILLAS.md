# Gestión de Planillas · actualización de revisión documental

24 de noviembre de 2026. Ruta institucional `/cotizaciones/planillas`.

## Operación

1. Abra un expediente pendiente desde Seguimiento de Planillas, Búsqueda General de Declaratoria o Historial de Empresa.
2. Si corresponde, active **Casos excepcionales**, escriba la explicación y guárdela. Use **Agregar documento adicional** junto al requisito correspondiente. Cada documento conserva su propio resultado, observaciones, comprobante y vínculo con un archivo del expediente.
3. Use los encabezados para consultar el estado y abrir el formulario. Seleccione **Aceptar documento** después de completar las comprobaciones o **Rechazar documento** para registrar el motivo. La sección se pliega después de guardar la decisión.
4. Use **Previsualizar documento** para consultar el archivo vinculado o el PDF oficial generado desde la versión presentada en el Portal. Los archivos y datos del Portal requieren una sesión institucional autorizada. El visor PDF del navegador proporciona paginación y zoom. El visor de imágenes tiene controles de ampliación y ajuste propios.
5. Apruebe después de verificar todos los requisitos y acreditar el total exacto. En una excepción, el total acreditado suma los comprobantes patronales aceptados. Una excepción exige explicación y resolución de todos los adicionales tanto para aprobar como para rechazar.

El botón de sol y luna vive en la barra institucional. Cotizaciones y Mora reutiliza la preferencia de INTEGRA y aplica sus colores oscuros a controles, tablas, paneles y estados. La preferencia se restaura antes de que cargue Angular y persiste al cerrar sesión.

```mermaid
flowchart TD
  E[Expediente pendiente] --> C{Caso excepcional}
  C -->|Sí| J[Explicación y documentos adicionales]
  C -->|No| R[Revisión de requisitos]
  J --> R
  R --> B[Validación y reserva del comprobante]
  B --> V[Decisión con versión del expediente]
  V -->|Aprobada| A[Recibo AF-06 por el total exacto]
  V -->|Rechazada| H[Historial y motivo]
```

## Persistencia, API y auditoría

- `gestion_declaraciones` guarda la condición excepcional y su explicación. `gestion_verificaciones` conserva registros por expediente, tipo e instancia, con una secuencia de revisión. La instancia `principal` permite leer las verificaciones anteriores a la migración. Los retiros quedan registrados como eventos y conservan los registros previos.
- `gestion_reservas_comprobantes` protege cada número mediante una clave primaria global. La normalización elimina espacios exteriores y unifica letras ASCII en mayúsculas. Preserva ceros iniciales, signos y los espacios internos. Los triggers de PostgreSQL reservan los números en la misma transacción que registra el pago. La ruta anterior de ventanilla usa la misma reserva. Se conserva el número vigente del propio documento al editarlo y se bloquea la reutilización de números sustituidos o retirados.
- El servidor hace cumplir los roles institucionales, la versión del expediente y la pertenencia de cada archivo a su declaración y requisito. La disponibilidad devuelve un conflicto genérico a revisores. El administrador puede consultar la referencia previa. La auditoría conserva el funcionario, la fecha, los cambios de excepción, verificaciones, retiros, duplicados y decisiones.
- Los recibos AF-06 de varios depósitos incluyen el desglose de números, fechas y montos en el anexo PDF y en la hoja adicional del Excel. El recibo conserva el pago consolidado y la fecha del último depósito para el flujo existente.

Las rutas usan `/api/cotizaciones/gestion-planillas`, JWT institucional y respuestas con la propiedad `data`. Las mutaciones exigen `revision` y rol de revisión.

| Método y ruta | Contrato |
|---|---|
| `POST /:id/caso-excepcional` | `revision`, `excepcional`, `justificacion` y `confirmarArchivo` al archivar datos guardados. |
| `POST /:id/verificaciones` | El contrato existente acepta además `instancia`, `accion` (`AGREGAR`, `REVISAR`, `RETIRAR`), `presentado` y `archivoId`. |
| `POST /:id/disponibilidad-comprobante` | `tipo`, `instancia`, `comprobante`. Devuelve `disponible` y, cuando procede, `mensaje` y `referencia`. |
| `GET /:id/documentos-portal` | Devuelve la instantánea original autenticada para el generador PDF oficial. El servidor comprueba empresa, trámite, periodo y versión. |

Un duplicado al guardar devuelve HTTP 409 con `comprobante_duplicado`. Una decisión con requisitos incompletos devuelve HTTP 422. La consulta de un documento fuera de alcance o ausente devuelve HTTP 403 o 404 según el caso.

## Migración y revisión de históricos

1. Desde `integra/`, ejecute `node ../backend/scripts/auditar-comprobantes.cjs` contra la base de destino autorizada. El informe de solo lectura cruza pagos originales de expedientes, datos sellados de recibos y notas estructuradas de la antigua ventanilla. Reporta las referencias en conflicto sin publicar el número bancario.
2. Si hay conflictos, coteje las referencias con los documentos originales y haga registrar por el área responsable la titularidad y la regularización aprobada de cada comprobante. Conserve los documentos financieros originales, la evidencia y el registro de la decisión. Repita el informe antes de aplicar la restricción. La migración detiene la transacción si detecta titulares distintos para el mismo número.
3. Con el informe conforme, ejecute `npm.cmd --prefix ../backend run prisma:deploy` y `npm.cmd --prefix ../backend run prisma:generate`. Reinicie el backend con el nuevo código. No se requieren variables nuevas.

En PostgreSQL local se examinaron 10 referencias de origen para cinco números identificables. No se detectaron duplicados ni referencias identificadas con número vacío. La migración `20261124120000_revision_excepcional` se aplicó en esa base. Un identificador histórico que dejó de existir en todas las fuentes disponibles requiere cotejo con los documentos originales.

## Archivos y verificación

| Área | Archivos creados y modificados |
|---|---|
| Gestión de Planillas en Angular | Se creó `documentos-portal.ts`. Se modificaron `planillas.page.ts`, `planillas.page.html`, `planillas.page.scss`, `planillas.page.spec.ts`, `gestion-planillas.model.ts` y `gestion-planillas.service.ts` en `integra/src/app/features/cotizaciones/planillas/`. |
| Tema | Se modificaron `integra/src/index.html`, `core/services/theme.service.ts`, `cotizaciones.page.scss` y `_material-cotizaciones.scss`. |
| Revisión, comprobantes y recibos | Se creó `comprobantes.js`. Se modificaron `gestion.service.js`, `gestion.routes.js`, `reglas.js` y `af06.js` en `backend/src/modules/gestion-planillas/`. En `backend/src/modules/cotizaciones/` se modificaron `cotizaciones.controller.js` y `cotizaciones.service.js` para integrar el registro de ventanilla. |
| Base de datos y auditoría | Se modificó `backend/prisma/schema.prisma`. Se crearon `backend/prisma/migrations/20261124120000_revision_excepcional/migration.sql` y `backend/scripts/auditar-comprobantes.cjs`. |
| Pruebas de backend | Se modificaron `base-pruebas.js`, `gestion.integration.test.js`, `confiabilidad.integration.test.js` y `portal.integracion.test.js` en `backend/src/modules/gestion-planillas/`. |

- La compilación de producción de Angular y la revisión de lint focalizada terminaron correctamente. El arranque del tema en el HTML de producción pasó tres escenarios de preferencia guardada y del sistema.
- La integración de backend pasó 91 pruebas en 11 suites sobre esquemas aislados de PostgreSQL. Incluye dos sesiones concurrentes, corrección del propio comprobante, retiro, bloqueo desde la ruta anterior de ventanilla y recibo de múltiples depósitos.
- En el entorno local, la consulta del expediente y la fuente del Portal devolvieron HTTP 200 con la misma versión. La consulta documental sin sesión devolvió HTTP 401. PostgreSQL confirmó cinco reservas históricas.
- Edge completó 31 pruebas de escritorio y 20 en la configuración móvil de 390 px. Se verificaron el cambio de paleta, la persistencia al volver a inicializar la aplicación, la generación de los tres PDF y la apertura y cierre del visor integrado. Queda pendiente un recorrido manual de los controles nativos de zoom y paginación del navegador.

La Matriz General queda reservada para la actualización que llegará por Git.

## Ajustes complementarios

- La papelera de cada requisito adicional elimina del formulario los registros vacíos de inmediato. Solicita confirmación si hay información guardada o en edición. La numeración visible se recalcula, mientras que los identificadores, los registros de auditoría y las reservas bancarias se conservan.
- **Explicación del caso excepcional \*** valida el texto mientras se edita. Un intento de aprobar o rechazar enfoca el campo si falta guardar la explicación. La activación inicial admite un borrador vacío. El guardado de la explicación rechaza texto compuesto sólo por blancos.
- Para regresar al flujo ordinario, retire individualmente los adicionales con datos y regularice la verificación del pago principal si es parcial. Si hubo trabajo documental excepcional, registre la explicación antes de desactivar. Cuando queden registros vacíos o una explicación guardada, confirme su archivo.
- `POST /:id/verificaciones` acepta `confirmarRetiro` al retirar un documento guardado con datos. Una decisión sin explicación devuelve HTTP 422 con `explicacion_excepcional_requerida`. La migración `20261124170000_control_cierre_excepcional` protege la creación de decisiones y el estado definitivo en PostgreSQL.
- El estilo circular de selección se comparte entre los controles nativos, los componentes Ionic y las opciones de sus diálogos. Las etiquetas de Afiliación y Kardex activan la casilla correspondiente. El Portal conserva la selección exclusiva del tipo de trámite.

| Área | Archivos de los ajustes complementarios |
|---|---|
| Gestión de Planillas | `planillas.page.html`, `planillas.page.scss`, `planillas.page.ts`, `gestion-planillas.service.ts` y `planillas.page.spec.ts` en `integra/src/app/features/cotizaciones/planillas/`. |
| Controles compartidos | Se creó `integra/src/theme/_seleccion.scss`. Se modificaron `integra/src/global.scss` y las plantillas de Bajas, Kardex, Permisos y Portal del Empleador. |
| API y pruebas | `gestion.service.js`, `gestion.routes.js`, `reglas.js`, `base-pruebas.js` y `gestion.integration.test.js` en `backend/src/modules/gestion-planillas/`. |
| PostgreSQL | Se creó `backend/prisma/migrations/20261124170000_control_cierre_excepcional/migration.sql`. |

La migración se aplicó en PostgreSQL local y la consulta encontró cero cierres excepcionales históricos sin explicación válida. Pasaron 92 pruebas de backend en PostgreSQL, 57 pruebas de Planillas y Portal en Edge y 22 pruebas de Planillas con la configuración móvil de 390 px. Se verificaron la compilación de producción, el lint de los archivos Angular de Planillas y la respuesta de ambas rutas y de la API en `localhost:4211`.

## Decisión individual por documento

- Cada documento aplicable, principal o adicional, muestra **En revisión**, **Aceptado** o **Rechazado**. La previsualización y la apertura de una sección conservan su estado. Un rechazo exige un motivo con texto. El rechazo de la declaración tiene su propio motivo obligatorio.
- El avance cuenta decisiones válidas. Para cerrar una declaración, decida individualmente todos los documentos. El sistema resalta los pendientes y enfoca el primero. Para aprobar siguen vigentes la aceptación de los requisitos aplicables, la justificación excepcional cuando corresponda y el pago exacto.
- Los resultados históricos se conservan. Una verificación inequívoca cuenta como aceptación. Una observación o un faltante con motivo cuenta como rechazo. Una marca de presentación o de faltante sin una decisión válida queda en revisión en la nueva pantalla. La consulta de expedientes pendientes en PostgreSQL local encontró cero marcas históricas de rechazo ambiguas.
- Al corregir una decisión de pago se conserva el último comprobante de esa instancia. Puede volver a aceptarse en el mismo registro. Los números sustituidos o pertenecientes a documentos retirados conservan su reserva histórica.
- La migración `20261124200000_motivos_revision_documental` refuerza los motivos obligatorios y la corrección del último comprobante en PostgreSQL. La API controla los pendientes y el resto de las reglas de cierre.

Los cambios abarcan `planillas.page.ts`, `planillas.page.html`, `planillas.page.scss`, `gestion-planillas.model.ts` y `planillas.page.spec.ts` en el módulo Angular, y `gestion.service.js`, `reglas.js`, `base-pruebas.js`, `reglas.test.js`, `gestion.integration.test.js`, `confiabilidad.integration.test.js` y `portal.integracion.test.js` en el módulo del backend.

La migración se aplicó en PostgreSQL local. Pasaron 93 pruebas de backend, 35 pruebas de Planillas y PDF en Edge de escritorio y 24 pruebas de Planillas en Edge con un ancho de 390 px. Se verificaron la compilación de producción y el lint de los archivos Angular de Planillas. Las rutas de Planillas y Portal del Empleador y la comprobación de salud de la API respondieron en `localhost:4211`.
