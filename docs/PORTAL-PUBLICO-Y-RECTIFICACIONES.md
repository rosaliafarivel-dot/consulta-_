# Portal público, convalidación de planillas y rectificación de declaraciones — INTEGRA 2.0

Fecha: 7 de diciembre de 2026.

## 1. Resumen de la implementación

Se completó la adecuación del Portal del Empleador para diferenciar el ciclo de declaración de las empresas públicas respecto de las privadas (a partir de `tipoEmpleador` / segmentación proveniente de Afiliaciones) y se consolidó el sistema de rectificación con sobrescritura operativa por control de versiones e historial interno de auditoría en Gestión de Planillas para ambos tipos de empresa.

Se reutilizaron íntegramente los motores existentes:
- Validador y conciliador XLSX de Validación de Planillas Salariales (`portal_planilla_validacion` y `portal_planilla_validacion_evento`), sin crear un segundo motor ni dar de alta personas/afiliaciones desde Excel.
- Motor de correlatividad de períodos (`portal-empleador-periodos.service.js`), convenios, congelamientos y proceso coactivo.
- Motor financiero de aportes (10%, rentistas 3%, subtabla SMN Bs 3.300,00) y liquidación de mora UFV/intereses/multas D.S. 25714.
- Motor centralizado de trazabilidad documental (`expedientes_documentales`, `documentos_emitidos`, UUID, QR, SHA-256 y control de estados).

## 2. Menú lateral y flujo actualizado de empresas públicas

### Menú lateral diferenciado
Para empresas catalogadas como **públicas** (`contextoEmpresa === 'PUBLICO'`), el menú lateral presenta:
1. `Inicio`
2. `Nueva declaración`
3. `Mis declaraciones`
4. `Validación de Planilla Salarial` (reutiliza `ValidacionPlanillasComponent` y corresponde al acceso de Recursos de la solicitud)
5. `Notificaciones` (vista preparada con estado vacío)
6. `Guía de usuario` (vista preparada con estado vacío)
7. `Reglamento` (vista preparada con estado vacío)
8. `Notaría` (conservada para ambos tipos de empresa)

Para empresas **privadas**, se conserva su navegación y ciclo digital habitual sin exigir carga obligatoria de Excel.

### Flujo obligatorio de empresas públicas
```mermaid
flowchart TD
  A["Nueva declaración: selección correlativa de período"] --> B["Consulta automática GET /validacion-planillas/periodo/:periodo"]
  B --> C{"Escenario de convalidación"}
  C -->|"A: SIN_PLANILLA"| D["Mensaje oficial + Ir a Convalidación de planillas conservando período"]
  C -->|"B/D: OBSERVADA / VIGENCIA_PERDIDA / REVALIDACION_REQUERIDA"| E["Resumen de inconsistencias + Subsanar observaciones en el borrador"]
  D --> F["Cargar XLSX o subsanar registros contra Afiliaciones"]
  E --> F
  F --> B
  C -->|"C: VALIDADA y vigente"| G["Recuperación automática de nómina, salarios y totales; Continuar declaración"]
  G --> H["Grilla salarial bloqueada en solo lectura + Subtabla SMN + Liquidación + COT-01"]
  H --> I["Designación de representante/pagador y confirmación"]
  I --> J["Revalidación transaccional en backend contra Afiliaciones y versión convalidada"]
  J --> K["Emisión de CUT, documentos oficiales y envío a Gestión de Planillas"]
```

### Vinculación entre Convalidación de planillas y Nueva declaración
- La consulta evalúa siempre el último borrador actualizado de `(empresaId, numeroPatronal, periodo)` y vuelve a conciliar sus filas en tiempo real contra el padrón vigente de **Afiliaciones**.
- **Escenario A (`SIN_PLANILLA`)**: Muestra el mensaje oficial y redirige a `Convalidación de planillas` con el período preseleccionado.
- **Escenario B (`OBSERVADA` / `EN_SUBSANACION` / `PENDIENTE_REGULARIZACION`)**: Muestra el resumen de inconsistencias pendientes, bloquea el avance y ofrece el botón **Subsanar observaciones** hacia el borrador existente.
- **Escenario C (`VALIDADA`)**: Incorpora automáticamente los trabajadores y conceptos salariales, muestra el resumen completo (período, cantidad de trabajadores, fecha de convalidación, archivo, versión, estado y totales salariales) y habilita **Continuar declaración** (además del acceso directo **Continuar en Nueva declaración** desde la ficha validada).
- **Escenario D (`VIGENCIA_PERDIDA` / `REVALIDACION_REQUERIDA`)**: Si cambiaron datos en Afiliaciones después de convalidar o si la declaración previa del período fue rechazada en Gestión de Planillas, invalida la vigencia anterior y exige subsanar o revalidar (`POST /:id/revalidar` actualiza `version` y `actualizado_en`).
- La grilla del Paso 2 permanece en solo lectura para empresas públicas, y el backend (`convalidacion.exigir`) vuelve a comprobar en la verificación del COT-01 y dentro de la transacción serializable de presentación que el `id`, la `version`, la vigencia en Afiliaciones y cada trabajador/concepto salarial coinciden exactamente con la planilla convalidada.

## 3. Mecanismo de rectificación, control de versiones e historial institucional

### Sincronización con Gestión de Planillas y tarjetas de atención
- Cuando un funcionario rechaza una declaración desde Gestión de Planillas (con motivo obligatorio), el disparador PostgreSQL `portal_notificar_cambio` incrementa `portal_sincronizacion` y notifica por SSE/respaldo automático al Portal del Empleador.
- En **Mis declaraciones**, las declaraciones rechazadas u observadas se destacan en la sección **Declaraciones que requieren atención** con indicador semántico (**Rojo** para `Rechazada`, **Ámbar** para `Observada`), período, CUT, fecha, motivo comunicado, documentos afectados (sin filtrar notas internas ni `justificacionExcepcional`) y el botón **Volver a declarar** (o **Subsanar observaciones**).
- Al pulsar **Volver a declarar**, el asistente fija el contexto del período rechazado para impedir seleccionar accidentalmente otro mes, recupera datos base cuando corresponde (exigiendo nueva convalidación en empresas públicas) y conserva la designación previa del **representante/pagador** como valor inicial editable en el Paso 5.

### Sobrescritura lógica y control de versiones
- Existe un único registro maestro por empresa y período en `planillas_salarios` (`@@unique([empresaId, periodoGestion, periodoMes])`), bloqueado transaccionalmente con `SELECT ... FOR UPDATE` sobre la empresa y aislamiento `Serializable` (con reintento controlado e idempotencia por `claveOperacion`).
- Cada presentación confirmada genera un expediente inmutable en `gestion_declaraciones` vinculado al mismo `planillaId`, conservando su instantánea íntegra (`datos.original`, `detalles`, `portal`, `decision`, `verificaciones`, `documentos` y `designacionesPagador`).
- Ejemplo: Versión 1 (`RECHAZADA`) $\rightarrow$ Versión 2 (`RECHAZADA`) $\rightarrow$ Versión 3 (`PENDIENTE` / `APROBADA`).
  - **Vista del empleador**: Consulta únicamente la última versión activa del período en `Mis declaraciones` (sin duplicados ni acceso a antecedentes internos).
  - **Vista institucional**: Conserva intactas las versiones 1 y 2 en PostgreSQL (protegidas contra `UPDATE`/`DELETE` por triggers institucionales).
- Las declaraciones `APROBADA`, pagadas o con recibos consolidados están protegidas contra sobrescritura tanto en servicio (`planillaEditable`, `validarPeriodoDeclarablePortal`) como por el trigger `portal_proteger_presentada`.

### Estructura del Historial de declaraciones rechazadas
Disponible exclusivamente para funcionarios institucionales autorizados tanto desde la nueva pestaña **Historial de declaraciones rechazadas** en Gestión de Planillas como desde el panel homónimo dentro del detalle de cada declaración:
- Empresa, NIT, Número patronal y Tipo de empresa (`Pública` / `Privada`).
- Período, Identificador de declaración (`id`), CUT original (`codigo`) y número ordinal de versión rechazada.
- Fecha/hora de presentación, fecha/hora de rechazo y funcionario responsable.
- Motivo del rechazo comunicado y observaciones institucionales internas (`justificacionExcepcional` y revisión documental por requisito).
- Datos salariales, referencia de convalidación (si aplica), nómina completa e importes calculados (aporte, nivelación SMN, actualización UFV, intereses, multas, recargos y total).
- Representante/pagador histórico registrado en esa versión.
- Documentos asociados (archivos y emisiones documentales con estado `SUSTITUIDO` y enlace de verificación QR).
- Versión sustituta (`id`, `codigo`, `version`, `estado`) y estado de la presentación vigente, con navegación directa a ambos expedientes.

## 4. Tratamiento de CUT, códigos y QR

- **Expediente y CUT**: El registro `planillas_salarios` mantiene la identidad única de la obligación del período y su `ExpedienteDocumental` (`origen = 'PLANILLA_SALARIOS'`). Dado que `gestion_declaraciones.codigo` posee restricción `@unique` y el trigger `portal_proteger_presentada` limpia `codigoTramite` al reabrir un período rechazado, cada nueva presentación emite su correlativo NTC/CUT vinculado al mismo `planillaId`, conservando los CUT anteriores en el historial institucional.
- **Documentos rechazados y QR**: Al rechazarse una declaración, sus PDF emitidos pasan a estado `SUSTITUIDO` con registro auditable del motivo en `movimientos_documento_emitido`.
  - Su código QR y `UUID` original siguen resolviendo en `/verificar/documento/:uuid` exactamente el documento histórico y su estado `SUSTITUIDO`, sin redirigir jamás a otro PDF.
  - En el Portal del Empleador (`propio`, `listarTramite` y `alcancePortal`), quedan bloqueadas la emisión y descarga de documentos pertenecientes a declaraciones rechazadas o sustituidas (`estado = 'VIGENTE'`), evitando que el empleador utilice documentación no vigente.
- **Reimpresión**: En `Mis declaraciones`, la descarga y reimpresión de la versión vigente recuperan exactamente el mismo `UUID`, `SHA-256` y bytes registrados al momento de su emisión, sin crear declaraciones, pagos ni numeraciones adicionales.

## 5. Servicios, endpoints y archivos involucrados

### Endpoints nuevos y actualizados
| Método y ruta | Alcance | Descripción |
| --- | --- | --- |
| `GET /api/portal-empleador/validacion-planillas/periodo/:periodo` | Portal Empleador | Evalúa vigencia de convalidación del período (`SIN_PLANILLA`, `OBSERVADA`, `VIGENCIA_PERDIDA`, `REVALIDACION_REQUERIDA`, `VALIDADA`), observaciones, nómina y totales. |
| `POST /api/portal-empleador/declarar-en-linea` | Portal Empleador | Exige y verifica `convalidacion: { id, version }` e integridad salarial en empresas públicas tanto en verificación como en confirmación transaccional. |
| `GET /api/cotizaciones/gestion-planillas/rechazadas` | Institucional INTEGRA | Listado paginado y filtrable (`q`, `periodo`, `tipoEmpleador`) del Historial de declaraciones rechazadas. Bloqueado para sesiones patronales (`401`/`403`). |
| `GET /api/cotizaciones/gestion-planillas/:id/rechazadas` | Institucional INTEGRA | Antecedentes rechazados completos vinculados al expediente consultado. Bloqueado para sesiones patronales (`401`/`403`). |

### Cambios en Prisma y PostgreSQL
No se requirieron tablas duplicadas ni migraciones destructivas; se reutilizaron `portal_planilla_validacion`, `portal_planilla_validacion_evento`, `planillas_salarios`, `gestion_declaraciones`, `gestion_decisiones`, `gestion_verificaciones`, `gestion_eventos`, `gestion_representantes_pagador`, `portal_sincronizacion` y las tablas del motor de trazabilidad documental.

### Archivos creados y modificados
- **Backend**:
  - `backend/src/modules/validacion-planillas/convalidacion.js` (creado)
  - `backend/src/modules/validacion-planillas/convalidacion.test.js` (creado)
  - `backend/src/modules/validacion-planillas/convalidacion.integration.test.js` (creado)
  - `backend/src/modules/validacion-planillas/borradores.js`, `routes.js`, `afiliaciones.js`
  - `backend/src/modules/cotizaciones/cotizaciones.service.js`, `portal-empleador-periodos.service.js`
  - `backend/src/modules/gestion-planillas/portal-integracion.service.js`, `gestion.service.js`, `gestion.routes.js`, `operaciones.js`, `base-pruebas.js`, `portal.integracion.test.js`
  - `backend/src/modules/trazabilidad-documental/documentos.service.js`, `portal.js`
- **Frontend**:
  - `frontend/src/app/core/services/cotizaciones.service.ts`
  - `frontend/src/app/features/cotizaciones/portal-empleador/portal-empleador.page.ts`, `.html`, `.forms.scss`, `.material.scss`, `.spec.ts`
  - `frontend/src/app/features/cotizaciones/portal-empleador/validacion-planillas.component.ts`, `.html`, `validacion-planillas.service.ts`
  - `frontend/src/app/features/cotizaciones/portal-empleador/selector-pagador.component.ts`
  - `frontend/src/app/features/cotizaciones/planillas/gestion-planillas.service.ts`, `planillas.page.ts`, `.html`, `.scss`, `.spec.ts`

## 6. Limitaciones y reglas institucionales pendientes de definición

1. **Declaraciones observadas**. Gestión de Planillas registra el estado y el motivo. El empleador repite el ciclo completo del mismo período y la empresa pública vuelve a validar la planilla antes de presentar. La migración `20261207120000_rectificar_declaracion_observada` incorpora ese estado y exige una decisión institucional trazable antes de reabrir el trámite. Los expedientes con recibos siguen protegidos.
2. **Contenidos de pestañas informativas**. `Notificaciones`, `Guía de usuario` y `Reglamento` muestran estados vacíos.
