# Seguimiento de planillas

Implementación limitada a Cotizaciones y Mora > Planilla. No cambia rutas del portal,
matriz, autenticación, roles ni cálculos financieros. Las operaciones anteriores de
ventanilla, historial, declaración manual y tesorería siguen disponibles.

## Archivos y contrato

- `planillas.page.{ts,html,scss}`: entrada al seguimiento, cabecera, navegación local,
  apertura del detalle existente y selector de empresa por ID real.
- `seguimiento-planillas.component.{ts,html,scss}`: componente NgModule con resumen,
  categorías, búsqueda, tabla, paginación y panel de detalle desplazable.
- `seguimiento-planillas.service.ts`: contrato tipado y consulta HTTP.
- `../cotizaciones.module.ts`: declara el componente, sin cambios de rutas.
- Backend: `seguimiento-planillas.service.js`, nueva ruta autenticada
  `GET /api/cotizaciones/planillas/seguimiento` en `cotizaciones.routes.js`.
- `cotizaciones.service.js`: exporta la función existente `calcularFechaLimite` para
  reutilizarla; no cambia su cálculo.

Parámetros: `q`, `categoria`, `orden=asc|desc`, `pagina`. Respuesta bajo `data`:
`registros`, `resumen`, `total`, `pagina`, `paginas`, `fechaConsulta`, `advertencia`.
25 filas por página. Búsqueda y clasificación se realizan en el servidor sobre el
conjunto completo, antes de paginar; no se limitan a la página del navegador.
Los contadores aplican la búsqueda textual, pero no la categoría seleccionada.

## Reglas conservadas y límites

- Fechas civiles de PostgreSQL DATE: se conserva YYYY-MM-DD. Instantes y fecha de
  consulta: America/La_Paz. La fecha límite es inclusiva hasta finalizar el día.
- Se reutiliza el fin del mes siguiente calculado por el servicio existente. Un
  plazo de sanción o matriz individual puede acortarlo, pero no ampliarlo.
  El AGENTS.md menciona días hábiles para mora, mientras que el código de
  presentación usa días calendario: este cambio conserva ese código y no redefine
  el calendario financiero. Una armonización requiere definición institucional.
- Prioridad: evidencia de aporte VIGENTE o recibo CONCILIADO con recibo oficial →
  Al día; recibo pendiente/reportado o deuda registrada → Por pagar; planilla
  BORRADOR/PRESENTADA/OBSERVADA o matriz PENDIENTE → Pendiente. Las obligaciones
  sin regularizar vencidas se separan como Fuera de plazo.
- APROBADA por sí sola no acredita pago. Un recibo PAGADO reportado aún requiere
  conciliación. No se resta el depósito reportado del saldo.
- Ausencia de registros o estados no reconocidos: sin clasificación, visibles en
  Todas. No se inventan períodos, importes ni nombres comerciales (no hay ese campo).
- Una matriz sin planilla conserva su empresa/período y permite revisar el detalle
  de seguimiento. Se deduplican matrices vinculadas por ID o empresa/período.
- Se usa PlanillaSalarios, fuente del módulo de Cotizaciones. PlanillaCotizacion
  pertenece al padrón y no acredita pago; no se fusionan ambos modelos.
- Una regularización posterior conserva la fecha límite y se identifica como
  tardía cuando existe fecha de pago posterior. No se crea un historial de cambios
  ficticio para registros que no tienen esa evidencia.
- La clasificación se recalcula en cada consulta, incluso después de cerrar la
  página. El refresco de 60 segundos y al volver a la pestaña es sólo complementario.
- No hay escrituras, recargos, sanciones, borrados ni migraciones nuevas.
- El alcance autenticado es el mismo de los listados generales existentes. No se
  introduce un esquema nuevo de permisos por empresa.

## Dependencia detectada en la base local

El commit anterior agregó modelos de recibos al schema Prisma, pero la base local
no contiene `recibos_aporte` (P2021). Se regeneró Prisma Client. Mientras falten esas
tablas, el endpoint usa la evidencia real de planillas/matriz y devuelve un aviso
visible: no puede verificar pagos por recibo. No se sustituyen errores de conexión
por datos vacíos ni se simula una integración completa. La puesta en marcha del
esquema de recibos es una dependencia previa ajena a este rediseño; no se ejecutó
`db push`, reset ni migraciones sobre datos históricos.

La consulta usa proyecciones sin detalles de trabajadores, pero la clasificación
requiere leer el conjunto completo en el servidor. Para volúmenes muy grandes se
puede trasladar esa proyección a una consulta SQL paginada conservando estas reglas.

## Validación

- Backend: 62 pruebas aprobadas en cuatro suites de seguimiento y cotizaciones;
  cubren autenticación, errores, cambio de día en La Paz, bisiestos, año nuevo,
  plazos individuales, regularización, búsqueda global, orden y paginación.
- Frontend: 5 pruebas específicas aprobadas en Edge headless, incluyendo render
  de 25 filas y panel con scroll. Se usó enfoque temporal de suite y se retiró.
- ESLint de archivos nuevos aprobado usando la configuración legacy del proyecto.
- Compilación de producción aprobada; advertencias previas de estilos y dependencias.
- Consulta PostgreSQL local: 4 empresas, 9 registros. Endpoint HTTP 200 en las cuatro
  categorías y Todas, con aviso de tablas de recibos faltantes.
- La suite general del frontend presenta fallos en PortalEmpleadorPage por un mock
  sin `listarRecibosTesoreria` y termina desconectando Karma. No se alteraron esos
  archivos, fuera del alcance solicitado.
- No fue posible inspeccionar visualmente escritorio/móvil: el controlador de
  navegador no tiene ningún navegador disponible. Se validaron plantilla estricta,
  render DOM y contenedores de scroll; falta esa revisión visual interactiva.
