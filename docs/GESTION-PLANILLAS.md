> Actualizaci?n 12/11/2026: las cargas internas y los recibos provisionales descritos en la versi?n inicial se sustituyeron. La integraci?n vigente y sus requisitos de operaci?n est?n documentados en `docs/INTEGRACION-TIEMPO-REAL-20261112.md`.

# Gestión de Planillas — entrega técnica

Fecha: 11 de noviembre de 2026. Ruta: `/cotizaciones/planillas`.

## Alcance y arquitectura comprobada

Se remodeló exclusivamente Gestión de Planillas. Ahora contiene exactamente:

1. Seguimiento de Planillas.
2. Búsqueda General de Declaratoria.
3. Historial de Empresa.

Se sustituyeron las vistas antiguas de ventanilla, declaración manual y tesorería
dentro de esta pantalla. No se cambiaron Portal del Empleador, Matriz, Recibos,
Convenios, estilos globales, rutas médicas ni fórmulas financieras existentes.

El repositorio real difiere de la guía inicial: dispone de Angular 20 + Ionic 8,
Express, JWT, Prisma 5 y PostgreSQL. La implementación utiliza esa infraestructura;
no guarda decisiones en localStorage ni simula una API externa conectada.

## Archivos

Modificados:

- `integra/src/app/features/cotizaciones/planillas/planillas.page.{ts,html,scss}`:
  navegación, expediente, checklist, decisiones, historial, confirmación y visor.
- `integra/src/app/features/cotizaciones/planillas/seguimiento-planillas.component.{ts,html,scss}`:
  componente compartido de seguimiento e historial, filtros y paginación.
- `integra/src/app/features/cotizaciones/planillas/seguimiento-planillas.component.spec.ts`.
- `integra/src/app/features/cotizaciones/planillas/SEGUIMIENTO.md`: referencia actualizada.
- `backend/prisma/schema.prisma`: seis entidades aditivas y relaciones al padrón y planillas existentes.
- `backend/src/modules/cotizaciones/cotizaciones.routes.js`: montaje del router específico.
- `backend/package.json` y lockfile: `pdf-lib@1.17.1`, validación y generación PDF.

Creados:

- `integra/src/app/features/cotizaciones/planillas/gestion-planillas.model.ts`.
- `integra/src/app/features/cotizaciones/planillas/gestion-planillas.service.ts`.
- `integra/src/app/features/cotizaciones/planillas/planillas.page.spec.ts`.
- `integra/karma.planillas.conf.js`: pruebas aisladas de escritorio/móvil.
- `backend/src/modules/gestion-planillas/gestion.routes.js` y `gestion.service.js`.
- `backend/src/modules/gestion-planillas/reglas.js`: fechas, dinero y requisitos.
- `backend/src/modules/gestion-planillas/recepcion.js`: adaptadores del legado y futura recepción.
- `backend/src/modules/gestion-planillas/recibo.js`: plantilla provisional sustituible.
- `backend/src/modules/gestion-planillas/reglas.test.js` y `gestion.integration.test.js`.
- `backend/prisma/migrations/20261111120000_gestion_planillas_documental/migration.sql`.
- `backend/scripts/rollback-gestion-planillas.sql` y este informe.

Eliminado: el antiguo `seguimiento-planillas.service.ts` del frontend, reemplazado
por el contrato documental tipado. El endpoint antiguo de seguimiento permanece
por compatibilidad; esta pantalla ya no lo consume.

## Persistencia e integridad

Se aplicó la migración nueva en la base **local del proyecto**, sin reset ni db push.
Tablas: `gestion_declaraciones`, `gestion_documentos`, `gestion_verificaciones`,
`gestion_decisiones`, `gestion_recibos`, `gestion_eventos`.

- Identificadores de envío y códigos únicos; decisión única por expediente y
  recibo único por decisión. Los archivos se deduplican por declaración, tipo y SHA-256.
- Snapshot de empresa, periodo, importes y nómina. No se modifica al cambiar datos
  posteriores en las tablas de origen. Las relaciones al padrón y planilla impiden
  eliminar esos registros mientras exista un expediente vinculado.
- Documentos originales o copias internas y PDF del recibo persistidos como BYTEA.
- Triggers impiden editar/borrar documentos, verificaciones, decisiones y eventos.
  Los expedientes finalizados son inmutables; los datos económicos del expediente
  tampoco se editan mientras está pendiente.
- El PDF se completa una sola vez. Su número, importe y fecha no cambian durante
  un reintento. Los recibos no son los recibos bancarios del módulo de Tesorería.
- Transacciones y actualización condicional de `revision` impiden guardar sobre
  una revisión desactualizada. Se devuelve HTTP 409 y se solicita actualizar.
- La decisión y la reserva de número de recibo se guardan juntas; la generación
  del PDF puede recuperarse después de una falla sin duplicar la decisión.
- El rollback suministrado se niega a borrar tablas si existen expedientes o
  eventos. No se ejecutó. Con datos, conservar las tablas y efectuar cualquier
  reversión con respaldo y procedimiento institucional, no borrando historia.

## API implementada

Base: `/api/cotizaciones/gestion-planillas`. Autenticación JWT existente;
las respuestas JSON usan `{ data: ... }` y los errores el formato del backend.

| Método y ruta | Función |
|---|---|
| GET `/sesion` | Identidad actual y capacidad de revisión verificadas en BD |
| GET `/declaraciones` | Seguimiento, indicadores e historial paginados |
| GET `/empresas?q=...` | Búsqueda de empresas, hasta 30 coincidencias |
| GET `/buscar?codigo=...` | Código COT-01/CUT exacto, nunca búsqueda aproximada |
| GET `/:id` | Expediente y requisitos aplicables |
| POST `/sincronizar` | Incorporar hasta 100 registros presentados del legado |
| POST `/:id/verificaciones` | Guardar revisión manual, incidencia y pago presencial |
| POST `/:id/documentos` | Adjuntar copia interna, multipart, máximo 15 MB |
| GET `/:id/documentos/:archivoId` | Contenido del archivo autenticado y ligado al expediente |
| POST `/:id/decision` | Aprobar/rechazar con versión, confirmación y clave idempotente |
| POST `/:id/recibo` | Generar pendiente o recuperar exactamente el PDF guardado |
| GET `/:id/historial?pagina=1` | Historial paginado para consulta institucional con acciones registradas, responsables, fechas y estado actual |
| GET `/:id/auditoria?pagina=1` | Auditoría técnica paginada de acceso administrativo |

Filtros del listado: `q`, `categoria=todos|dentro|mora`, `orden=asc|desc`, `pagina`,
`fechas=todas|hoy|semana|mes|rango`, `desde`, `hasta`, `periodo=AAAA-MM`, `empresaId`,
`estado=PENDIENTE|APROBADA|RECHAZADA`. El historial exige seleccionar empresa.
Se consultan 25 registros por página; no se envía toda la nómina en los listados.
Contadores y página se obtienen en una transacción RepeatableRead del mismo conjunto.
Las búsquedas se retrasan 300 ms y cancelan la petición anterior.

## Reglas y permisos

- Pendientes incluye sólo expedientes recibidos sin decisión. **Nunca BORRADOR**.
- Decisión documental y cumplimiento temporal son dimensiones independientes.
- Vencimiento documental: último día calendario del mes siguiente, inclusivo.
  Maneja bisiestos y cambio de año. Las fechas operativas usan America/La_Paz.
- Se conservan creación, presentación digital, recepción, pago bancario,
  presentación presencial, verificación y decisión como conceptos distintos.
  Los registros DATE del legado señalan explícitamente que no tienen hora.
- La revisión tardía no transforma una presentación puntual en tardía. Un pago
  desconocido queda «pendiente de acreditación» y no se declara pagado ni tardío
  por inferencia. Los incumplimientos acreditados permanecen tras la aprobación.
- Cinco requisitos obligatorios cuando no hay mora; seis cuando hay presentación
  o pago fuera de plazo. La liquidación no aplicable no bloquea aprobación.
- COT-01, nóminas y liquidación requieren archivos disponibles y revisión manual.
  Boletas bancarias y documentos de la Gestora son presenciales. Los archivos
  adjuntados por el funcionario se etiquetan como **COPIA INTERNA**.
- Incidencias obligatorias, documentos ausentes, pago sin corroborar o monto
  diferente del total bloquean la aprobación. Un cambio local sin guardar también
  bloquea el botón; el servidor siempre vuelve a validar los datos persistidos.
- Rechazo disponible aun con requisitos incompletos, exige motivo y confirmación.
  No emite recibo. No hay acciones para borrar, reabrir o reasignar una decisión.
- Importes en PostgreSQL Decimal, cálculos de control con Prisma.Decimal y
  transporte como cadenas decimales. El recibo utiliza exactamente el total
  persistido, sin recalcular aportes ni UFV.
- Reutiliza los usuarios y roles: `admin` y `recepcionista` con acceso al módulo
  pueden revisar y reimprimir. Los demás roles con acceso a `/cotizaciones` sólo
  consultan. El administrador usa los permisos existentes; no hay otro login.
- El servidor verifica usuario activo, rol activo y acceso actual en BD, sin
  confiar en el rol o nombre enviado desde el navegador. Se auditan denegaciones,
  conflictos, verificaciones, archivos, decisiones y reimpresiones.
- El alcance es institucional/nacional para los roles autorizados; no se inventó
  un esquema de autorización por empresa que el sistema todavía no posee.
- PDF/PNG/JPEG se validan por contenido. Se rechazan PDF corruptos, cifrados o con
  acciones activas detectadas. El visor recibe blobs de endpoints autenticados,
  nunca una URL arbitraria aportada por el usuario. Una falla de visualización
  permite registrar incidencia y retirar la verificación.

## Datos existentes y futura integración

«Actualizar recibidas» copia únicamente PRESENTADA/OBSERVADA y estados finales
existentes. No cambia el estado, los aportes ni los pagos del portal o de la matriz.
La comprobación local incorporó **5 presentadas** y excluyó **4 borradores**.
Los cinco expedientes permanecen pendientes: no se aprobó/rechazó ni acreditó
ningún pago del usuario durante las pruebas.

Cuando existe un código CUT en las observaciones se conserva exactamente. Cuando
no existe código, se asigna el identificador interno explícito `COT-01-LEG-{id}`.
No se convierte una resolución ASUSS o un NIT en código patronal.

El total proviene del COT-01/planilla y su referencia de liquidación persistida,
cuando existe. Una liquidación posterior con otro total se presenta como
inconsistencia: no reemplaza silenciosamente el monto declarado. No se inventan
archivos originales, UFV, fecha de pago ni autor de decisiones históricas.

`recibirEnvio(envio, documentos, opcionesInstitucionales)` deja preparado el
contrato interno de una API futura. Requiere envío único, código COT-01, empresa,
periodo, fecha de presentación con zona horaria, importes exactos y dependientes.
Acepta archivos digitales COT01/PLANILLAS/LIQUIDACION, no comprobantes presenciales.
Los reintentos idénticos devuelven el expediente existente; un contenido distinto
con el mismo identificador devuelve conflicto. Una nueva presentación debe tener
otro identificador/código y nunca sustituye el expediente resuelto.

El transporte externo, sus credenciales, autorización entre sistemas, cola de
sincronización y devolución de decisiones al portal **no están conectados**.
No se expuso públicamente el adaptador ni se inventó una dirección de servidor.
Las excepciones de vencimiento sólo se inyectan desde opciones institucionales
del adaptador, no desde el cuerpo del empleador. La llegada al servidor y la
presentación del portal se conservan separadas.

## Recibo y validación institucional pendiente

La plantilla contiene institución, INTEGRA, número único, COT-01, empresa, patronal
si consta, periodo, funcionario, fecha de aprobación/emisión, desglose y total.
Se identifica como:

**CONSTANCIA INTERNA PROVISIONAL — NO SUSTITUYE COMPROBANTE BANCARIO DE PAGO.**

No contiene firmas, sellos digitales inventados ni validación bancaria.
`recibo.js` se sustituirá cuando se reciba el formato oficial. Los PDF ya emitidos
se preservan; el cambio de plantilla no los reescribe.

Requieren validación institucional antes del uso productivo nacional: calendario
documental frente al calendario financiero existente; atribuciones de los roles;
política de nueva versión y corrección de datos inconsistentes; almacenamiento y
retención documental; formato/numeración oficial; despliegue HTTPS y operación de
la integración externa. No se alteró el calendario ni las fórmulas de otros módulos.

## Pruebas y resultados

- **22 pruebas nuevas de backend**, incluidas transacciones PostgreSQL reales en
  un esquema temporal `gp_test_*` eliminado al terminar. Cubren meses especiales,
  31/oct vs 1/nov, pago independiente, importes, archivos, recepción idempotente,
  paginación, permisos, checklist, rechazo, aprobación, concurrencia, inmutabilidad
  y recuperación de PDF. No usan expedientes del usuario para decidir.
- **94 pruebas existentes** aprobadas de cotizaciones, planillas y liquidación.
- **7 pruebas frontend** aprobadas con Edge headless, ejecutadas en configuraciones
  de escritorio, tablet y móvil: tres pestañas, filtros, respuestas obsoletas, transferencia
  exacta, rechazo, bloqueo, consulta y contención de desbordamiento horizontal.
- ESLint del módulo aprobado con la configuración legacy existente.
- Compilación de producción aprobada. Permanecen advertencias anteriores de
  presupuestos SCSS y dependencias CommonJS en módulos ajenos.
- HTTP local: importación, seguimiento, búsqueda exacta e historial devuelven 200.
  Contadores comprobados: 5 pendientes = 5 sin incumplimiento acreditado + 0 fuera
  del plazo. La aprobación se mantiene bloqueada por documentación faltante.
- La inspección visual interactiva no pudo realizarse: el controlador de navegador
  no dispone de superficies conectadas. Se comprobaron render DOM, estilos y
  contenedores en Edge headless; queda la revisión visual manual en dispositivos.

Comandos desde `integra/` (cargar `backend/.env` en el proceso de backend sin
imprimir secretos):

```powershell
# Frontend: indicar el ejecutable de Chrome/Edge disponible.
$env:CHROME_BIN='C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$env:GESTION_ANCHO='390' # repetir con 1366 para escritorio
node node_modules/@angular/cli/bin/ng.js test --configuration=ci --karma-config=karma.planillas.conf.js --include='src/app/features/cotizaciones/planillas/*.spec.ts'

$env:ESLINT_USE_FLAT_CONFIG='false'
node node_modules/eslint/bin/eslint.js 'src/app/features/cotizaciones/planillas/*.ts' 'src/app/features/cotizaciones/planillas/*.html'
npm.cmd run build -- --progress=false
```

Backend: ejecutar Jest con `GESTION_INTEGRATION=1`, filtro
`src/modules/gestion-planillas` y `--runInBand`. La cuenta de prueba debe tener
permiso para crear/eliminar **esquemas temporales** en la base local. No utilizar
la prueba de integración contra una base de producción.
