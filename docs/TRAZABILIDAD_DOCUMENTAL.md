# Trazabilidad documental del Portal del Empleador e INTEGRA

Todo nuevo módulo o funcionalidad que genere documentos PDF oficiales deberá utilizar obligatoriamente el motor centralizado de trazabilidad documental. Está prohibido implementar mecanismos de emisión oficial que omitan el registro documental, UUID, QR, SHA-256, versionado y asociación al expediente correspondiente.

## Emisión y descarga

1. El módulo autoriza la operación y recupera los datos del trámite en el servidor. Entrega al motor el tipo, título público, generador, empresa cuando corresponde, origen, referencia real del trámite, revisión de los datos, nombre del archivo y usuario emisor.
2. El motor bloquea el expediente por origen y referencia en una transacción. Si la revisión ya existe, reutiliza su registro y PDF. Una revisión nueva recibe UUID v4, código documental, número de versión y vínculo a la versión anterior.
3. El generador devuelve los bytes del PDF. El motor incorpora el pie de verificación con QR vectorial, UUID, expediente, documento, versión, fecha y número de página. El QR incluye exclusivamente la URL del verificador. El tamaño exterior del QR es de 27,5 mm con margen de cuatro módulos.
4. El motor calcula SHA-256 sobre el PDF definitivo y guarda los bytes y el registro en PostgreSQL. Las restricciones de unicidad y la transacción protegen contra duplicados. El disparador de la base protege la identidad, los metadatos de emisión, la huella y el PDF frente a cambios o borrados.
5. La respuesta oficial sale mediante `documentos.enviar`, con validación de SHA-256 y cabecera `X-Documento-UUID`. Las descargas autenticadas recuperan los bytes de esa emisión. Si el PDF o el registro fallan, la transacción se revierte.

El middleware `control-emision` supervisa las respuestas de Cotizaciones y Portal, incluidas las rutas de cotizaciones anidadas en empresas. Bloquea respuestas PDF, archivos con firma PDF y descargas con nombre PDF que carezcan de clasificación autorizada. Las excepciones de borrador, histórico y archivo recibido se declaran en las rutas auditadas. Una prueba de arquitectura detecta nuevas excepciones.

Los expedientes de planillas se asocian a la planilla de origen. Un recibo consolidado se asocia a la operación de pago y se puede localizar desde los trámites incluidos en sus períodos. Las notas y los informes usan el encadenamiento de actuados persistido. Los reportes de consulta se agrupan por tipo y selección canónica. El período y la empresa, cuando existen, complementan esas referencias.

El procedimiento funciona en el backend Express con Prisma y PostgreSQL. Se reutilizan PDF-LIB y las plantillas jsPDF existentes. Las plantillas HTML de Convenios se imprimen con Chromium local administrado mediante Puppeteer Core, con JavaScript desactivado. La generación del QR es local y el UUID y SHA-256 usan las primitivas criptográficas de Node.js.

## Integridad y estados

- **Vigente.** Última emisión activa de su familia.
- **Sustituido.** Emisión anterior conservada en el expediente. Se muestra al consultar su QR y se puede descargar con permisos. La rectificación de una declaración mantiene el registro de su versión previa.
- **Anulado.** Un administrador puede cambiar el estado mediante `PATCH /api/cotizaciones/trazabilidad-documental/:uuid/anular`, con motivo obligatorio. El cambio queda registrado con usuario, fecha y estados previo y nuevo. El contenido y la operación contable conservan sus datos originales.
- **Vista previa y borrador.** La vista muestra una marca visible de borrador. Puede usar la plantilla sin registrar una emisión. Estado de ingresos dispone de un endpoint específico de vista previa.
- **Histórico anterior a la implementación.** Los recibos archivados conservan su contenido y se devuelven con `X-Documento-Historico`. Para una revisión histórica de la que falta el PDF original, el servicio informa que el archivo no está disponible.

## Verificador y acceso al registro

El QR abre `/verificar/documento/:uuid`. La consulta pública incluye institución, título, códigos, versión, fecha, estado y la huella necesaria para comprobar el archivo. Los PDFs, el nombre de la empresa, los trabajadores, el usuario emisor y los documentos relacionados requieren acceso autenticado según corresponda.

El usuario selecciona un PDF de hasta 30 MB para comparar su SHA-256 en el navegador mediante Web Crypto. El archivo permanece en el dispositivo. La coincidencia del archivo y la vigencia administrativa se presentan por separado. La verificación confirma que el archivo coincide con el registro de INTEGRA y el estado asociado.

En Mis declaraciones se muestran los documentos emitidos, sus versiones y los controles para visualizar, descargar o verificar. La API del Portal verifica la empresa de la sesión y aplica la restricción vigente de FORM-COT-01 y del paquete. En INTEGRA, las descargas y las consultas de relacionados usan la sesión institucional y el acceso a Cotizaciones o Mora.

| API | Uso |
|---|---|
| `GET /api/verificar/documento/:uuid` | Estado público por UUID. Límite de consultas por dirección IP. |
| `GET /api/cotizaciones/trazabilidad-documental/:uuid/relacionados` | Registros relacionados para un funcionario autorizado. |
| `GET /api/cotizaciones/trazabilidad-documental/:uuid/archivo` | Copia original con sesión de INTEGRA. |
| `GET /api/portal-empleador/trazabilidad-documental/:uuid/relacionados` | Registros relacionados de la empresa autenticada. |
| `GET /api/portal-empleador/trazabilidad-documental/:uuid/archivo` | Copia original con sesión patronal. |
| `GET /api/portal-empleador/tramites/:codigo/documentos-emitidos` | Documentos y versiones del trámite y sus pagos asociados. |

## Inventario de los generadores auditados

Cada fila oficial usa el motor para emitir e insertar QR y UUID, vincular el expediente, calcular SHA-256 y habilitar la verificación. La prueba de arquitectura incluida en Jest verifica los generadores, rutas de entrega y excepciones inventariadas.

| PDF oficial | Módulo | Generador y plantilla | Expediente | Cobertura |
|---|---|---|---|---|
| Planilla de sueldos con nivelación SMN | Portal, Ventanilla y Convenios | jsPDF y AutoTable, `portal-documentos-plantilla.ts` | Planilla salarial | Integrado |
| Liquidación de aportes y mora, individual o de períodos conjuntos | Portal y Ventanilla | jsPDF y AutoTable, `portal-documentos-plantilla.ts` | Planilla salarial, según el trámite presentado | Integrado |
| FORM-COT-01 | Portal y Ventanilla | jsPDF y AutoTable, `portal-documentos-plantilla.ts` | Planilla salarial | Integrado |
| Paquete documental del trámite | Portal | PDF-LIB concatena las plantillas anteriores | Planilla salarial | Integrado |
| Recibo oficial de aportes AF-06, individual y consolidado | Cotizaciones y Portal | PDF-LIB, `af06.js` y `recibos.js` | Planilla, declaración u operación consolidada | Integrado |
| Recibo de Ingreso Oficial y Recibo de Pago de Aportes | Gestión de Planillas y Portal | PDF-LIB, `recibos-institucionales.js` | Operación de pago del Portal | Integrado |
| Boleta complementaria | Cotizaciones y Portal | PDF-LIB, `recibos.js` | Expediente del recibo individual | Integrado |
| Kárdex de Cotizaciones | Matriz general | PDF-LIB, `kardex-pdf.js` | Empresa, gestión y selección de consulta | Integrado |
| Matriz general de aportes | Matriz general | PDF-LIB, `matriz-general-pdf.js` | Gestión y selección de consulta | Integrado |
| Estado de ingresos, resumen, detalle y reporte diario | Cotizaciones | PDF-LIB, `estado-ingresos-pdf.js` | Selección de consulta | Integrado |
| Tabla de amortización de convenio | Convenios | HTML institucional y Chromium, `convenios-plantillas.ts` | Convenio registrado | Integrado |
| Recibo de pago de cuota | Convenios | HTML institucional y Chromium, `convenios-plantillas.ts` | Convenio y cuota pagada | Integrado |
| Orden de depósito inicial del 30 % | Convenios | HTML institucional y Chromium, `convenios-plantillas.ts` | Referencia de la orden calculada en el servidor | Integrado |
| Nota de Aviso | Mora y Convenios | HTML institucional y Chromium, `convenios-plantillas.ts` | Actuación registrada | Integrado |
| Nota de Cargo/Cobro | Mora y Convenios | HTML institucional y Chromium, `convenios-plantillas.ts` | Actuación y aviso vinculado | Integrado |
| Informe coactivo | Mora y Convenios | HTML institucional y Chromium, `convenios-plantillas.ts` | Actuación y cargo o aviso vinculado | Integrado |
| Detalle de mora, incluidos sus cortes | Mora | HTML de impresión y Chromium, `mora.js` | Corte persistido o empresa y selección de consulta | Integrado |
| Boleta Interna, Form. DM-11, Hoja de Transferencia y Comprobante de Garantía de Carnet | Consulta Externa | HTML institucional y Chromium, `trazabilidad-documental/consulta-externa.js` | Interconsulta / CarpetaGarantiaCarnet | Integrado |

Las vistas previas del Portal y de Estado de ingresos, la simulación de amortización y la vista de una planilla sin fuente presentada son borradores. Los comprobantes bancarios, documentos firmados aportados y respaldos de congelamiento se conservan como archivos recibidos. Las exportaciones de datos a Excel existentes en INTEGRA siguen su flujo habitual.

### Resultado por familia documental

| Familia | Integración | QR leído | UUID | Expediente | SHA-256 | Verificación | Prueba |
|---|---|---|---|---|---|---|---|
| Planilla de sueldos y nivelación SMN | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Liquidación de aportes y mora | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| FORM-COT-01 | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Paquete del trámite | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Recibo de aportes AF-06 | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Boleta complementaria | Completa | Sí | Sí | Sí | Sí | Sí | Plantilla sintética correcta |
| Kárdex de Cotizaciones | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Matriz de aportes | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Estado de ingresos | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Tabla de amortización | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Recibo de cuota | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Orden de depósito inicial | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Nota de Aviso | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Nota de Cargo | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Informe coactivo | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |
| Detalle de mora | Completa | Sí | Sí | Sí | Sí | Sí | Correcta |

La muestra de recibo AF-06 se emitió transaccionalmente en un esquema de pruebas. La complementaria se comprobó mediante su plantilla y el motor con datos sintéticos. Las demás muestras se obtuvieron de las fuentes de la base demo. La comprobación del verificador y la autorización incluye pruebas HTTP del registro común.

## Configuración y pruebas

- Aplicar la migración `20261202150000_trazabilidad_documental` con `npm run prisma:deploy` y generar el cliente con `npm run prisma:generate`.
- Configurar `DOCUMENTOS_URL_PUBLICA` con la URL HTTPS estable del frontend que sirve la ruta del verificador. En desarrollo se admite HTTP en loopback. Los QR emitidos conservan la URL original.
- Instalar Chromium en el servidor de emisión HTML y configurar `DOCUMENTOS_CHROMIUM` si el ejecutable usa una ruta distinta de Edge en Windows o `/usr/bin/chromium` en Linux. Ejecutar el backend con un usuario que admita el sandbox de Chromium.
- Instalar dependencias desde `backend/` con el frontend disponible en el mismo repositorio. El paso `postinstall` prepara las plantillas compartidas. Al modificarlas, ejecutar `npm run documentos:compilar`.
- Ejecutar `npm test` en el backend para la comprobación de arquitectura. La integración con PostgreSQL se habilita con `GESTION_INTEGRATION=1`, una base local inicializada y `npm test -- --runInBand trazabilidad-documental`. La prueba usa un esquema efímero.

## Validación del 3 de diciembre de 2026

- Migración aditiva aplicada a las bases locales `integra_git_qa_1796009491701` e `integra_portal_demo_20261129`. Cliente Prisma generado y validado.
- Compilación de producción de Angular completada. El proceso conserva advertencias de optimización CommonJS de dependencias del proyecto.
- Pruebas de Cotizaciones, Portal, verificador, gestión documental y permisos regionales completadas con 234 casos correctos de backend y 124 casos correctos de frontend en Edge headless. Tres pruebas optativas de histórico de mora requieren su esquema específico y quedaron omitidas en ese comando.
- Dieciséis familias documentales renderizadas en 99 páginas. Los 99 QR se decodificaron y coincidieron con la URL del UUID registrado. Se inspeccionaron las páginas de muestra y se añadió una regresión automatizada para la posición del pie y la lectura del QR.
- Comprobación por HTTP de emisión patronal, copia original patronal e institucional, coincidencia SHA-256, metadatos públicos, historial y versiones, acceso restringido y vista previa.
- La prueba general del backend conserva 18 suites fallidas y 40 casos fallidos en otros módulos, entre ellos Almacenes, Activos y Sincronización. Las suites del alcance documental pasan. La compilación general de pruebas frontend tiene un import anterior sin resolver en `carnet.util.spec.ts`. Las pruebas del alcance se ejecutaron con una configuración local que excluye ese archivo.
- El conector de control visual del navegador estaba indisponible. Se completaron las pruebas de Edge headless, la comprobación HTTP y la inspección visual de PDF renderizados. La revisión interactiva de las pantallas mediante ese conector quedó pendiente.

Las evidencias locales están en `.local/qa-documentos/`. El inventario cubre el 100 % de los mecanismos PDF oficiales auditados en Cotizaciones, Mora y Portal del Empleador.

## Añadir un tipo documental

Agregar el generador o plantilla en el módulo correspondiente, autorizar el recurso, construir el contenido desde la fuente persistida y llamar a `documentos.emitir`. Proporcionar un tipo estable de la nueva familia, una referencia canónica de expediente y una revisión que cambie únicamente cuando cambie su fuente oficial. Entregar el resultado con `documentos.enviar` o recuperar una copia por UUID. Incorporar el tipo al inventario y verificar su descarga, autorización y QR con pruebas. El motor admite nuevas familias como datos.

La clave idempotente incorpora la revisión de la fuente, `versionPlantilla` y la versión del procesamiento central. Al cambiar la presentación oficial, actualizar `versionPlantilla` en el adaptador. La versión anterior conserva sus bytes y su acceso por UUID.

## Referencias

- [Generación local de QR](https://github.com/kazuhikoarase/qrcode-generator/blob/master/js/README.md)
- [Operaciones sobre páginas PDF](https://pdf-lib.js.org/docs/api/classes/pdfpage)
- [Criptografía nativa](https://nodejs.org/api/crypto.html)
- [Opciones de impresión PDF en Chromium](https://pptr.dev/api/puppeteer.pdfoptions)
