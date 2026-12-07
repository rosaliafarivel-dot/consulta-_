# Representante/pagador y recibos del Portal del Empleador

El Paso 5 solicita una designación antes de la presentación formal. La opción **Trabajador de la empresa** verifica la identidad contra Personas y Afiliaciones y exige que el trabajador figure en al menos uno de los períodos presentados. **Otros** guarda el nombre, CI y complemento opcional en el trámite. La designación no modifica el padrón, el representante legal ni los accesos.

En **Mis declaraciones → Ver e imprimir documentos**, el empleador consulta o cambia la designación vigente. Los expedientes anteriores sin designación muestran que está pendiente. Los datos de la planilla quedan fijados al presentar. Después de emitir un recibo, una nueva designación se registra como una versión posterior y el PDF emitido conserva los datos utilizados al aprobar.

Gestión de Planillas muestra la designación y su historial en la operación. Después de cotejar documentos y conciliar los comprobantes, el funcionario abre ambos borradores. Cada borrador lleva la marca **BORRADOR · SIN VALIDEZ DOCUMENTAL**. La aprobación registra los dos PDF con un QR, UUID, SHA-256 y versión propios en el expediente de pago. El flujo conserva el recibo AF-06 y las descargas históricas.

## Datos, permisos y sincronización

La migración `20261204150000_gestion_representante_pagador` crea `gestion_representantes_pagador`. Cada fila guarda el expediente, el tipo de designación, la identidad capturada en ese momento, el actor, la fecha y la versión. La clave compuesta por declaración y versión distingue cada cambio. El estado anterior se consulta en la versión precedente. Una declaración de varios períodos comparte una secuencia anclada en el primer expediente del envío.

El Portal valida la empresa con la sesión patronal. Gestión de Planillas comprueba la autorización institucional existente. Las consultas públicas de QR devuelven metadatos documentales sin el nombre ni el CI del pagador.

La presentación y los cambios confirman en PostgreSQL la revisión de sincronización que usa el canal SSE existente. La vista institucional relee la operación cuando recibe el cambio. El servidor vincula la confirmación de la vista previa al funcionario, la revisión de la operación y las versiones de las designaciones. La emisión y los cambios de pagador se serializan con el bloqueo de empresa. Si el cambio se confirma primero, el funcionario debe revisar el nuevo borrador. La aprobación y el registro documental se confirman juntos.

## API

| Método y ruta | Uso |
| --- | --- |
| `POST /api/portal-empleador/empresas/:empresaId/declarar-en-linea` | La acción `candidatos-pagador` acepta períodos que ya verificaron su COT-01. La presentación formal incluye `representantePagador`. |
| `GET /api/portal-empleador/tramites/:codigo/representante-pagador` | Consulta la designación vigente y los candidatos del expediente propio. |
| `PATCH /api/portal-empleador/tramites/:codigo/representante-pagador` | Registra una versión mediante `version` y `representante`. |
| `GET /api/cotizaciones/gestion-planillas/operaciones/:id/representantes/historial` | Consulta institucional de las versiones, en orden descendente. |
| `POST /api/cotizaciones/gestion-planillas/operaciones/:id/recibos/vista-previa` | Comprueba la revisión y devuelve dos borradores y una confirmación. |
| `POST /api/cotizaciones/gestion-planillas/operaciones/:id/decision` | La aprobación de un trámite del Portal incluye `revisionRecibos`, obtenida de la vista previa. |
| `GET /api/cotizaciones/gestion-planillas/operaciones/:id/recibos/:uuid` | Recupera los bytes registrados del documento, sujeto a autorización. |

## Campos de RECSIVBVOZ.xlsx

| Campo en el Excel | Fuente en INTEGRA |
| --- | --- |
| Encabezados, títulos y líneas de firma | Hojas **RECIBO OFICIAL** y **RECIBO APORTES**. |
| Lugar, administración regional y fecha | Regional capturada en el COT-01 y fecha de emisión en Bolivia. |
| Hemos recibido de / Cotizante | Razón social guardada con la declaración. |
| Salario cotizable | Base cotizable de la sección C del COT-01, con la base conservada por el expediente histórico cuando corresponde. |
| Períodos, trabajadores y días de mora | Períodos del trámite, total de dependientes por período y días de la liquidación original. |
| Porcentaje y aporte | Tasa registrada y aporte consolidado de la declaración. La plantilla requiere una tasa del 10 %. |
| Actualización, interés y multas de mora | Desglose guardado por el motor de liquidación. |
| Multas de Afiliaciones, Ministerio, convenios y otros ingresos | Renglones de la plantilla sin concepto conciliado en este flujo, indicados con un guion. |
| Forma de pago | Depósitos bancarios aceptados en la operación, con el banco registrado. |
| Total y monto literal | Total de la operación conciliada y conversión a letras a partir del mismo importe. |
| Sello/Firma Representante | Nombre de la versión designada, en el Recibo de Ingreso Oficial. |
| Firma Liquidador y VoBo Inmediato Superior | Espacios para las firmas en el Recibo de Pago de Aportes. |
| QR, UUID y datos de emisión | Registro central de trazabilidad documental. |

## Archivos del cambio

- **Datos** · `backend/prisma/schema.prisma` y la migración indicada arriba.
- **Backend** · `backend/src/modules/gestion-planillas/representante-pagador.js`, `recibos-institucionales.js`, `operaciones.js`, `gestion.routes.js`, `gestion.service.js`, `portal-integracion.service.js`, `recibos.js` y las rutas y el servicio de `backend/src/modules/cotizaciones/`.
- **Frontend** · Modelo de pagador y cliente de Cotizaciones en `frontend/src/app/core/`. Selector, módulo y página en `frontend/src/app/features/cotizaciones/portal-empleador/`. Vista de revisión, modelo y cliente institucional en `frontend/src/app/features/cotizaciones/planillas/`.
- **Pruebas** · Suites de Portal, Cotizaciones, confiabilidad y trazabilidad. Esquemas PostgreSQL efímeros creados por `base-pruebas.js`.

## Verificación y límites

La migración se aplicó a la base local `integra_portal_qa_segmentacion`. Las muestras de uno, dos y tres períodos se emitieron con datos sintéticos en esquemas efímeros. Sus QR coinciden con los UUID registrados y los bytes descargados coincidieron con el SHA-256 de la consulta pública durante la prueba. Al eliminar esos esquemas, los UUID de las muestras dejan de estar disponibles en línea.

La compilación de producción terminó correctamente. Pasaron 155 pruebas backend en 18 suites y 48 pruebas Angular del Portal. La integración con PostgreSQL comprobó la conciliación, la emisión simultánea con un cambio de designación, los reintentos y el aislamiento por empresa. El caso discontinuo con recargos se comprobó con datos sintéticos en una prueba de la plantilla.

En Edge se revisaron los selectores de ambos borradores, el control de zoom y la renovación automática del visor al guardar otra designación mientras el funcionario lo tenía abierto. En el Portal se guardaron y confirmaron cambios de designación en una empresa pública en modo claro y una empresa privada en modo oscuro.

Cuando los períodos seleccionados tienen distintos pagadores, la empresa debe confirmar una designación común para emitir el consolidado. Si falta la regional, existen regionales diferentes o la tasa registrada difiere del 10 %, la vista previa informa la inconsistencia. Una variante oficial para esos casos o para conceptos de convenios requiere su plantilla y fuente institucional. Las pruebas QA abarcaron los flujos de datos y documentos en el entorno local. La impresión física y la conformidad gráfica institucional del diseño adaptado quedan pendientes.
