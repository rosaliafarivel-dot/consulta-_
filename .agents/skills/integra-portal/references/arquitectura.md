# Arquitectura y contratos

## Mapa del repositorio PortEmpleador

| Aspecto | Punto de partida desde la raíz |
| --- | --- |
| Frontend Angular/Ionic | `integra/package.json`, `integra/angular.json`, `integra/src/app/app-routing.module.ts` y las carpetas `core`, `shared`, `shell` y `features` |
| Portal del Empleador | `/portal-empleador` → `integra/src/app/features/cotizaciones/portal-empleador/` → `/api/portal-empleador` |
| Ventanilla y Matriz General | `/cotizaciones/planillas` y `/cotizaciones/matriz-general` → `integra/src/app/features/cotizaciones/`. Verifica redirecciones en `cotizaciones.module.ts` |
| API y persistencia | `backend/package.json`, `backend/src/app.js`, `backend/src/modules/cotizaciones/`, `backend/src/modules/gestion-planillas/`, `backend/prisma/schema.prisma` y `backend/prisma/migrations/` |
| Decisiones previas y operación local | `docs/CONFIABILIDAD-PORTAL-PLANILLAS-20261113.md`, `docs/GESTION-PLANILLAS.md`, `docs/ejecucion-local.md` y `docs/BASE-COMPARTIDA.md`. Contrasta informes fechados con el código activo |

Portal y Planillas funcionan sobre API y PostgreSQL compartido. En otros módulos puede haber servicios, datos locales o catálogos con otro origen. Seguir el consumidor hasta la fuente evita implementar persistencia en el lugar equivocado. Confirma versiones y scripts en los manifiestos. La copia de referencia usa Angular 20, Ionic 8, TypeScript 5.9 y RxJS 7 en el frontend, con Node.js, Express 4 CommonJS y Prisma 5 en el backend.

## Angular, Ionic y TypeScript

- Respeta la estructura `NgModule` y el lazy loading del área que editas. Mantén separados el acceso patronal y el shell interno. Reutiliza servicios tipados, formularios, componentes compartidos y convenciones de RxJS del módulo.
- Modela estados y DTOs de forma explícita. Normaliza respuestas parciales, importes y fechas en el límite adecuado y evita silenciar incompatibilidades con `any` o aserciones forzadas. Conserva el significado de períodos de cotización y fechas civiles.
- Gestiona carga, error y cancelación de peticiones según el patrón local. Evita que una respuesta atrasada, una recarga o dos clics deshagan una actualización válida. Si toca eventos en tiempo real, verifica reconexión y recuperación del estado desde el servidor.

## Node.js, Express y Prisma

- Traza montaje de ruta, middleware, controlador, servicio y consulta Prisma. Reusa el esquema de validación y error de la ruta. Mantén las decisiones de negocio y permisos por recurso en el servidor, con el alcance derivado de la identidad autenticada.
- Para cotizaciones, sigue la liquidación y normalización existentes antes de introducir cálculo. Revisa decimal, unidad, moneda, redondeo, vigencia por período y disponibilidad de UFV. Para cambios de importación comprueba el recorrido de Excel a nómina y el total que queda persistido.
- Identifica restricciones de unicidad, versión de estado e idempotencia antes de cambiar una escritura. Agrupa en la misma transacción las escrituras que deban confirmarse juntas. Verifica coherencia de decisión, estado de planilla, recibo, complementaria, matriz y saldo cuando correspondan. Un evento o reintento recupera un resultado confirmado o devuelve el conflicto correspondiente a un contenido distinto.
- Si cambia el esquema, inspecciona el historial y crea una migración que preserve registros existentes y sus relaciones. Valida el cliente Prisma y prueba con datos de la versión anterior en un entorno local aislado. Conserva la versión histórica de declaraciones rectificadas y los documentos que ya fueron emitidos según el flujo vigente.
