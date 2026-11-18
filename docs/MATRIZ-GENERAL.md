# Matriz General — planificación y arquitectura

Fecha: 18/11/2026. Estado: estructura de navegación implementada; integración financiera futura.

## 1. Resumen Ejecutivo del Módulo

Actualizar la sección interna «Matriz y Mora» a **Matriz General**, separada de Gestión de Planillas. Usuarios: operadores de cotizaciones y funcionarios con acceso al módulo. Las cuatro vistas iniciales son Estado de Ingresos, Matriz, Kardex y Detalle Mora; muestran exclusivamente un título y un mensaje de preparación.

El marco institucional indicado por el proyecto comprende cotizaciones CSCyRA/ASUSS, Ley 924, DS 25714 y Ley 2434. Este trabajo no interpreta ni valida normas, ni cambia fórmulas, plazos o importes. Sus reglas definitivas deberán confirmarse antes de implementar consultas financieras nuevas.

### Alcance inmediato y decisiones

- Conservar AppShell, AuthGuard, NgModules y estilo de Gestión de Planillas; no utilizar PacienteContextoService.
- Ruta principal `/cotizaciones/matriz-general`; pestañas con rutas hijas persistentes y navegación atrás/adelante.
- `/cotizaciones/matriz` redirige a la nueva entrada. La consulta anterior se conserva en `/cotizaciones/matriz/consulta-anterior`, con sus servicios y pruebas actuales.
- No modificar lógica ni componentes de Gestión de Planillas, Portal o Convenios.
- No crear tablas, endpoints, conexiones, datos de ejemplo, cálculos ni migraciones en esta entrega.
- Mantener nombres y rutas del menú recibidos desde instalaciones anteriores mediante un adaptador de presentación; actualizar también el catálogo JSON utilizado por el seed, sin ejecutar el seed.

## 2. Historias de Usuario / Casos de Uso

1. Como funcionario de cotizaciones, quiero abrir Matriz General desde el menú para acceder a su nueva organización.
   - Dado un menú con la ruta anterior, cuando se carga, entonces se muestra «Matriz General» y se abre la nueva ruta conservando los demás atributos y permisos.
2. Como funcionario, quiero navegar entre las cuatro secciones para identificar su ubicación futura.
   - Dada la pantalla, cuando selecciono una pestaña, entonces se activa su enlace y se muestra únicamente su título y mensaje de preparación.
   - Dada una URL de pestaña, cuando recargo o navego atrás/adelante, entonces se conserva la vista correspondiente.
3. Como operador de planillas, quiero continuar trabajando con el flujo existente para mantener la recepción y aprobación.
   - Dado el módulo actualizado, cuando abro `/cotizaciones/planillas`, entonces se mantiene su componente y su comportamiento.
4. Como responsable técnico, quiero conocer los datos reutilizables para implementar consultas sin duplicar información.
   - Dado el esquema y los servicios existentes, cuando consulto esta documentación y su inventario, entonces distingo relaciones confirmadas, limitaciones y propuestas sin migraciones ejecutadas.

## 3. Arquitectura y Contratos de Datos

### Evidencia del proyecto analizado

El código real supera la descripción histórica de AGENTS.md: Angular **20** con NgModules e Ionic 8; Express y Prisma 5 con PostgreSQL. Frontend: `environment.apiUrl` → HttpClient → interceptor de autenticación → API. Backend: `backend/src/app.js` monta rutas y middleware; controladores/servicios consultan el cliente compartido `backend/src/config/prisma-client.js`. La configuración carga DATABASE_URL en el servidor, nunca en el navegador. No se necesita otro pool ni cliente Prisma.

El [inventario completo](MATRIZ-GENERAL-INVENTARIO.md) describe todos los modelos, columnas físicas, PK, FK, unicidad e índices declarados en `backend/prisma/schema.prisma`, y las migraciones versionadas. Una declaración en el esquema no demuestra que esté desplegada en una base remota. La comprobación local de catálogo se informa por separado.

### Datos existentes que se reutilizarán

| Fuente confirmada | Identidad y relaciones | Uso futuro y límites |
|---|---|---|
| Empresa / empresas | PK mpr_id; NIT único | Dimensión empresa. El NIT y la resolución ASUSS no reemplazan al número patronal. |
| AccesoPortal / portal_accesos | PK/FK empresaId; numeroPatronal único | Relacionar patronal provisionado con empresa; nunca exponer passwordHash. |
| PlanillaCotizacion / planillas_cotizacion | PK plc_id; FK empresa; única empresa/año/mes | Declaración agregada por tipo de asegurado. No acredita pagos. |
| DetallePlanillaCotizacion / detalles_planilla_cotizacion | PK dpc_id; FK planilla, cascade; único planilla/tipo | Cantidades y montos declarados; no duplicar con nómina salarial. |
| PlanillaSalarios / planillas_salarios | PK pls_id; FK empresa; única empresa/año/mes; código y clave de presentación únicos opcionales | Cabecera salarial y borradores/versiones del portal. Total aporte es resumen de detalle, no ingreso bancario. |
| DetalleAporte / detalles_aporte | PK dap_id; FK planilla, cascade | Nómina y aportes. CI es texto, no FK a Persona. |
| DeclaracionGestion / gestion_declaraciones | UUID; envioId y codigo únicos; FK empresa y planilla opcional, restrict | Expediente recibido y versión documental; total declarado, pagoVerificado y datos JSON. Hay varios expedientes posibles por planilla. |
| VerificacionGestion / gestion_verificaciones | UUID; FK declaración, restrict | Revisiones históricas; no inferir acreditación de cada revisión. usuarioId es escalar sin FK declarada. |
| DecisionGestion / gestion_decisiones | UUID; FK declaración única, restrict; claveOperacion única | Decisión institucional idempotente. usuarioId no tiene FK declarada. |
| ReciboGestion / gestion_recibos | UUID; FK decisión única, restrict; número único | total representa monto pagado; datos conserva totalDeclarado, pagado, saldo y comprobante. Complementaria dentro del mismo registro no es un pago adicional. |
| DocumentoGestion / gestion_documentos | UUID; FK declaración, restrict; único declaración/tipo/sha256 | Evidencia documental en bytes, no para listas consolidadas. |
| EventoGestion / gestion_eventos | UUID; FK declaración opcional, restrict | Trazabilidad de operaciones, no libro contable de débitos/créditos. |
| MatrizControlAportes / matriz_control_aportes | PK mca_id; FK empresa; FK planilla opcional única; única empresa/año/mes | Estado/resumen del período y saldo registrado; evitar sumarlo de nuevo al total de declaración. |
| LiquidacionMora / liquidaciones_mora | PK lqm_id; FK planilla | Historial de liquidaciones y parámetros; varias por planilla, algunas anuladas. |
| SancionPlanilla / sanciones_planilla | PK spl_id; FK planilla única | Sanción separada; confirmar relación con total ya liquidado antes de agregarla. |
| NotaAviso, NotaCargo, InformeCoactivo | PK propias; FK empresa y vínculos opcionales de liquidación/nota; números únicos | Cobranza y sus estados, no ingresos. |
| ConvenioPago y CuotaConvenio | PK cvp_id/cuc_id; FK empresa/convenio; única convenio/número | Saldos y cuotas; no existe enlace explícito convenio ↔ cada obligación incluida. |
| BloqueoMora / bloqueos_mora | PK blm_id; FK empresa | Estado administrativo; no agregar automatismos desde las nuevas pestañas. |
| CotizacionUfv / cotizaciones_ufv | PK ufv_id; fecha única | Parámetros históricos ya existentes; sin nuevas consultas ni cálculos en las vistas preparadas. |
| Rol, Usuario, Modulo, ModuloRol, ItemMenu | Roles, módulo y catálogo de menú | Mantener autenticación y acceso existentes. AuthGuard comprueba sesión; no reemplaza autorización del servidor. |

`ingresos_cabecera` y `ingresos_detalle` corresponden a **entradas de almacén**, y `kardex_pacientes` al ámbito **clínico**. No son registros financieros de cotizaciones. No se encontró un libro mayor patronal normalizado ni una tabla genérica de pagos con múltiples aplicaciones por obligación en el esquema.

### Registro actual de planillas y vínculos

1. `backend/src/modules/gestion-planillas/portal-integracion.service.js` guarda PlanillaSalarios y DetalleAporte en una transacción; bloquea empresa y comprueba versión/idempotencia.
2. Al presentar, crea DeclaracionGestion con planillaId, empresaId, período y código; conserva un snapshot documental e inserta EventoGestion. Una rectificación conserva el expediente rechazado anterior.
3. `gestion-planillas/gestion.routes.js` valida peticiones; `gestion.service.js` comprueba actor, rol y acceso al módulo; registra verificaciones y decide dentro de una transacción.
4. La aprobación emite ReciboGestion mediante `recibos.js` y actualiza MatrizControlAportes. El saldo y pago parcial ya se almacenan; la complementaria es evidencia del saldo, no acreditación de su cobro.
5. `recepcion.js` y `historial-fuentes.js` permiten incorporar/consultar fuentes históricas; no deben invocarse como efecto de las nuevas consultas. Una consulta de sesión existente puede sincronizar legado: no reutilizar ese endpoint como lectura financiera pura.
6. `planillas/planillas.service.js` mantiene PlanillaCotizacion agregada; es una fuente distinta de la salarial, sin FK entre ambas. Emparejar por empresa/período sólo será una conciliación explícita, no una equivalencia automática.

Identificadores de unión: IDs internos para relaciones; empresaId+año+mes para control del período; DeclaracionGestion.id para expediente; planillaId para salarial; envioId/clavePresentacion para idempotencia; código COT-01/NTC/CUT como referencia visible y búsqueda. `periodo` es texto YYYY-MM en expedientes y dos enteros en planillas/matriz. Conservar ambas representaciones sin alterar columnas.

### Diagrama de relaciones confirmadas (esquema actual)

```mermaid
erDiagram
  Empresa ||--o| AccesoPortal : identifica
  Empresa ||--o{ PlanillaCotizacion : declara
  PlanillaCotizacion ||--o{ DetallePlanillaCotizacion : contiene
  Empresa ||--o{ PlanillaSalarios : presenta
  PlanillaSalarios ||--o{ DetalleAporte : contiene
  Empresa ||--o{ DeclaracionGestion : recibe
  PlanillaSalarios o|--o{ DeclaracionGestion : versiona
  DeclaracionGestion ||--o{ DocumentoGestion : respalda
  DeclaracionGestion ||--o{ VerificacionGestion : verifica
  DeclaracionGestion ||--o| DecisionGestion : resuelve
  DecisionGestion ||--o| ReciboGestion : emite
  DeclaracionGestion o|--o{ EventoGestion : audita
  Empresa ||--o{ MatrizControlAportes : controla
  PlanillaSalarios o|--o| MatrizControlAportes : referencia
  PlanillaSalarios ||--o{ LiquidacionMora : liquida
  PlanillaSalarios ||--o| SancionPlanilla : sanciona
  Empresa ||--o{ ConvenioPago : acuerda
  ConvenioPago ||--o{ CuotaConvenio : contiene
  Empresa ||--o{ BloqueoMora : registra
  Empresa ||--o{ NotaAviso : notifica
  Empresa ||--o{ NotaCargo : reclama
  Empresa ||--o{ InformeCoactivo : procesa
  LiquidacionMora o|--o{ NotaAviso : sustenta
  LiquidacionMora o|--o{ NotaCargo : sustenta
  NotaAviso o|--o| NotaCargo : precede
  NotaCargo o|--o| InformeCoactivo : precede
```

### Arquitectura futura propuesta (no conectada)

```mermaid
flowchart LR
  V[Cuatro componentes Angular] --> F[Servicio de consulta futuro]
  F --> H[HttpClient + interceptor existentes]
  H --> R[Rutas Express futuras con JWT y autorización institucional]
  R --> Q[Consultas de Matriz General]
  Q --> P[Cliente Prisma compartido]
  P --> D[(Tablas existentes PostgreSQL)]
```

| Sección | Fuente y estrategia propuesta | Persistencia nueva |
|---|---|---|
| Estado de Ingresos | ReciboGestion → DecisionGestion → DeclaracionGestion → Empresa; sumar recibos acreditados según fecha acordada y estado válido | Ninguna inicialmente; consulta agregada. Definir anulaciones, fecha bancaria/emisión, moneda y pagos posteriores. |
| Matriz | Empresa + planillas + MatrizControlAportes; agrupar por empresa/período, resolver revisiones antes de unir | Ninguna inicialmente. La matriz ya existe; una vista SQL sólo si mediciones justifican su uso. |
| Kardex | Cronología de expedientes, verificaciones, decisiones, recibos, liquidaciones y eventos con fuente e ID | Consulta histórica inicialmente. Un libro de movimientos financieros requeriría reglas de inmutabilidad, reversión y saldo aún no definidas. |
| Detalle Mora | MatrizControlAportes + PlanillaSalarios + LiquidacionMora + sanción/cobranza | Ninguna inicialmente; consultar registros persistidos. No recalcular ni activar liquidarMora al abrir una vista. |

No se recomiendan tablas nuevas obligatorias. Si se confirma pago múltiple/aplicación a varias obligaciones, evaluar **PagoCotizacion** y **AplicacionPagoCotizacion**; si se exige libro contable, evaluar **MovimientoCotizacion**. Son nombres conceptuales, sin columnas definitivas ni migración. Sus PK, FK a empresa/obligación/pago, unicidad de operación y restricciones de importe se especificarán después de resolver el modelo de obligación y la conciliación de recibos existentes.

### Contratos preliminares de consulta

Los siguientes son bocetos de transporte, no DTOs publicados ni servicios activos:

```ts
interface FiltroMatrizGeneralPropuesto {
  empresaId?: number;
  periodoDesde?: string; // YYYY-MM; semántica por sección pendiente
  periodoHasta?: string;
  pagina?: number;
}
interface ReferenciaOrigenPropuesta {
  empresaId: number;
  planillaId?: number | null;
  declaracionId?: string | null;
  origen: string; // catálogo pendiente
  idOrigen: string;
}
interface PaginaConsultaPropuesta<T> {
  registros: T[];
  total: number;
  pagina: number;
  fechaConsulta: string;
}
```

Los renglones financieros se definirán después de confirmar campos: importes decimales como cadenas en JSON, fechas civiles distintas de timestamps, valores ausentes como null y referencias al origen. No inventar saldos ni clasificar falta de registro como mora. No almacenar datos financieros en los componentes ni copiar nóminas al nuevo módulo.

Transporte futuro tentativo: GET `/api/cotizaciones/matriz-general/{estado-ingresos|matriz|kardex|detalle-mora}`, query con filtros validados y respuesta `{ data: PaginaConsultaPropuesta<T> }`; 200 consulta, 400 filtros, 401 sesión, 403 permiso. No existen estos endpoints en esta entrega. Los existentes incluyen GET `/api/empresas/:empresaId/cotizaciones/matriz`, GET `/api/cotizaciones/matriz`, GET `/api/cotizaciones/planillas/:id/liquidaciones` y consultas de expedientes; reutilizar lógica tras revisar autorización y semántica, sin invocar POST de liquidación o sincronización.

### Integridad, índices y riesgos a resolver

- Respetar FK y onDelete existentes; no eliminar evidencia para limpiar listados. Los campos usuarioId/usuarioRegistroId/abogadoId no implican FK donde el esquema no declara relación.
- Unir por ID y validar coincidencia de empresa/período entre planilla, expediente y matriz: sus FK individuales no garantizan esa igualdad. Revisar huérfanos e inconsistencias antes de proponer restricciones compuestas.
- La matriz es un resumen mutable; no basta para reconstruir todos los saldos históricos. Los snapshots de recibos/documentos son evidencia deliberada y no se reemplazan por datos actuales de empresa/nómina.
- Evitar multiplicación de montos por JOIN 1:N: reducir expedientes/liquidaciones a la versión o conjunto válido antes de agregar recibos; nunca sumar a la vez total declarado, pagado y saldo como ingresos.
- Reutilizar índices actuales: empresa/período único en ambas planillas y matriz; empresa/estado; declaración por empresa/período/recepción y planillaId; evento declaración/fecha; liquidación planilla/estado.
- Índices candidatos, **no creados**: ReciboGestion(fecha,id) para consolidaciones paginadas; EventoGestion(fecha,id) para cronología global; LiquidacionMora(planillaSalariosId,fechaLiquidacion,id) para historia ordenada. Confirmar filtros, EXPLAIN y volumen antes de migrar. No duplicar índices únicos de PostgreSQL.
- Definir fecha de corte, criterio de recibo vigente/anulado, rectificaciones, pagos complementarios y asignación convenio-obligación; no deducirlos por observaciones de texto.
- Mantener Decimal en servidor/BD. Acordar redondeo, zona America/La_Paz y reglas financieras antes de implementar cálculos.
- Futuras rutas deben validar sesión y autorización institucional en servidor, con alcance de empresa y sin credenciales del portal. No basta con ocultar enlaces o con AuthGuard. El actor de Gestión de Planillas es referencia de autorización, no endpoint de sincronización a reutilizar.
- No crear triggers, jobs, sincronizaciones nuevas ni efectos laterales de lectura. No crear vistas materializadas hasta definir su actualización.

## 4. Plan de Ejecución Paso a Paso

### Entrega actual

1. Inspeccionar aplicación, rutas, estilos, autenticación, servicios, esquema completo y migraciones; registrar inventario verificable.
2. Crear contenedor Matriz General y cuatro componentes independientes con mensajes de preparación.
3. Configurar rutas hijas, enlace activo y redirección antigua; conservar consulta anterior y ruta de Planillas.
4. Adaptar etiqueta/ruta de menú sin escribir datos de negocio ni ejecutar seed.
5. Verificar compilación, navegación, acceso directo y regresión de Planillas/consulta anterior.
6. Registrar archivos y resultados de comprobación en esta documentación.

### Implementación futura, condicionada a requisitos definitivos

1. Definir con cotizaciones los campos y criterios de cada vista, fechas, estados y conciliación; aprobar ejemplos reales anonimizados y criterios de aceptación.
2. Auditar datos/constraints del entorno destino en modo lectura. Resolver referencias incompletas por procedimiento institucional, sin inventar datos.
3. Implementar consultas de fuentes existentes y DTOs de lectura, pruebas de no duplicación, permisos y precisión; primero Matriz y Detalle Mora persistida.
4. Implementar Estado de Ingresos desde recibos válidos y Kardex de operaciones con origen identificable; confirmar qué historia puede reconstruirse.
5. Sólo si se demuestra necesidad, diseñar entidades de pago/aplicación/movimiento y sus FK, claves idempotentes e índices. Preparar migración aditiva revisable; probar en copia, conciliación y respaldo antes de desplegar. Ninguna migración de negocio está preparada ni ejecutada aquí.
6. Añadir servicios de consulta Angular reutilizando HttpClient, interceptor y cliente Prisma del servidor. Componentes por sección consumirán esos contratos, sin conexiones paralelas.
7. Validar con datos reales autorizados, estados excepcionales, varias versiones/liquidaciones, pagos parciales, historia, navegación móvil y regresión de Planillas. Activar escrituras sólo cuando su flujo se defina.

## Verificación y archivos

### Resultados de esta entrega

| Comprobación | Resultado |
|---|---|
| `npm.cmd run build` | Correcto; conserva advertencias de optimización CommonJS de dependencias del proyecto. |
| `npm.cmd test -- --configuration=ci --browsers=ChromeHeadless --reporters=dots` con CHROME_BIN apuntando a Edge | **136/136 pruebas correctas**, incluidas navegación real de módulos lazy-loaded, menú, Planillas y consulta anterior. |
| `npm.cmd run lint` | Todos los archivos pasan. |
| `git diff --check` | Sin errores de espacios/conflictos. |
| Auditoría del esquema | **112 modelos** inventariados, con columnas, relaciones y restricciones declaradas. |
| Catálogo PostgreSQL local | La inicialización de Prisma no permitió completar la conexión, incluso fuera del sandbox. No se certifica el estado desplegado. No se ejecutaron migraciones, seed ni escrituras de negocio. |

Las pruebas nuevas comprueban la redirección antigua, los cuatro enlaces, su estado activo, las URLs directas, el cambio por clic y la ausencia de llamadas financieras en la nueva vista. La comprobación de interfaz se ejecutó en Edge Headless mediante Karma; no se afirma una revisión visual manual ni una conciliación con datos reales de la base.

### Archivos modificados

- `integra/src/app/core/services/modulo.service.ts`: adaptación de nombre/ruta del catálogo antiguo exclusivamente en presentación.
- `integra/src/app/features/cotizaciones/cotizaciones.module.ts`: entrada lazy-loaded nueva y rutas de compatibilidad; conserva ruta/componente de Planillas.
- `integra/src/app/features/cotizaciones/matriz/matriz.page.html`: título de la consulta anterior actualizado a Matriz General.
- `integra/src/assets/data/menus.json`: nombre y ruta del catálogo para instalaciones/seed futuros, sin ejecutar seed.

### Archivos creados

- `integra/src/app/core/services/modulo.service.spec.ts`: regresión del catálogo y conservación del menú Planillas.
- `integra/src/app/features/cotizaciones/matriz-general/matriz-general.module.ts`: NgModule y rutas hijas.
- `integra/src/app/features/cotizaciones/matriz-general/matriz-general.page.ts`, `.html`, `.scss`: contenedor y navegación visual.
- `integra/src/app/features/cotizaciones/matriz-general/matriz-general.page.spec.ts`: navegación integrada de los módulos reales.
- `integra/src/app/features/cotizaciones/matriz-general/seccion-preparada.scss`: presentación común de las cuatro vistas iniciales.
- `integra/src/app/features/cotizaciones/matriz-general/estado-ingresos/estado-ingresos.component.ts`, `.html`.
- `integra/src/app/features/cotizaciones/matriz-general/matriz/matriz.component.ts`, `.html`.
- `integra/src/app/features/cotizaciones/matriz-general/kardex/kardex.component.ts`, `.html`.
- `integra/src/app/features/cotizaciones/matriz-general/detalle-mora/detalle-mora.component.ts`, `.html`.
- `docs/MATRIZ-GENERAL.md`: alcance, historias, arquitectura, ER, contratos tentativos, fases y entrega.
- `docs/MATRIZ-GENERAL-INVENTARIO.md`: inventario completo del esquema y migraciones versionadas.

Organización preparada: cada sección tiene directorio, componente y plantilla propios dentro del NgModule lazy-loaded. Sus futuros servicios de consulta se añadirán cuando se definan los contratos, utilizando los servicios HTTP y autenticación existentes. No se agregan servicios vacíos, endpoints ficticios ni clientes de base de datos al frontend.
