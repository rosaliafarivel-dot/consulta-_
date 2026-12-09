# Estado del proyecto

> Instantánea al **2026-12-09**. Actualizar al cerrar cada tarea relevante (ver protocolo en `AGENTS.md`). El histórico de noviembre está en `ESTADO_ACTUAL_SISTEMA.md` (no es la fuente actual).

## Git
- Rama: `main` sincronizada con `origin/main` en `328bdb4 feat(cotizaciones): completar respaldos patronales, PDF por rango en ingresos y avisos coactivos` (23 commits desde `8423e71`, incluyendo `origin/feat/login-sigep-y-convenios`, `origin/feat/convenios-tasacion-portal` y `origin/feat/guia-interactiva-y-portal`).
- Respaldo de trabajo previo sin commitear en `stash@{0}` (`wip-local-20261208-antes-pull-origin-main`, que conserva la variante WIP previa de SIGEP/`documento-salarial.js`/`planilla-salarial` y ediciones locales en `cotizaciones`/`gestion-planillas`/`validacion-planillas`); de ese respaldo se restauraron únicamente `AGENTS.md`, `docs/*.md` y `.agents/rules/*.md`.
- Ramas remotas históricas sin mergear en `origin/main` dejadas fuera por corresponder a etapas previas (`integra/` o prototipo TS de oct/nov 2026): `origin/feat/reportes-generales-estado-ingresos`, `origin/feat/integra-planillas`, `origin/feat/modulo-integra-planillas`.
- Trabajo reciente integrado desde `origin/main` (`8423e71..328bdb4`): login visual interactivo con mapa de Bolivia (`mapa-bolivia-login`), validación SIGEP (`sigep.js`, `sigep.test.js`, `planilla-sigep-vista`, migración `20261208140000_validacion_planillas_sigep_metadatos`), mejoras en convenios/tasación/Informe Técnico PDF, PDF por rango en estado de ingresos, respaldos patronales y avisos coactivos. **[POR CONFIRMAR]** actualización detallada en `docs/{MODULES,ARCHITECTURE,UI_UX,TRAZABILIDAD_DOCUMENTAL}.md` para las nuevas pantallas/servicios traídos por `328bdb4`.

## Implementado (verificado por código/docs)
- Cotizaciones: planillas, matriz, mora con cortes diarios e histórico, congelamiento jurídico, convenios, notas de aviso/cargo/informe coactivo, bloqueos, UFV/BCB, kárdex, estado de ingresos, matriz general.
- Portal del Empleador: acceso, cambio de contraseña, asistente de declaración, validación/convalidación para empresas públicas, rectificaciones, mis declaraciones, tiempo real, verificador público.
- Trazabilidad documental para 16 familias de PDF.
- 34 módulos frontend / ~75 routers backend de salud y administración (madurez individual no verificada).

## Pendientes y riesgos
| # | Tema | Evidencia | Estado |
|---|---|---|---|
| 1 | Migración fallida `20261128200000_cotizaciones_portal_mora` bloquea `prisma migrate deploy` (`P3009`); la BD local se sincronizó con `prisma db push --skip-generate` y `prisma generate` se completó tras reiniciar los servicios locales | `npx prisma migrate deploy` / `npx prisma db push --skip-generate` (2026-12-09) | Bloqueo parcial en `migrate deploy` |
| 2 | Esquema con "modelos recientes sin migración versionada" (por eso `db push` en arranque local) | `scripts/iniciar-local.ps1` | Sin identificar qué modelos |
| 3 | Suites backend fallando (18 suites / 40 casos en Almacenes, Activos, Sincronización) | `docs/TRAZABILIDAD_DOCUMENTAL.md` (3-dic) | No re-ejecutado hoy |
| 4 | `carnet.util.spec.ts` rompe compilación global de Karma (import sin resolver) | `docs/TRAZABILIDAD_DOCUMENTAL.md`, `docs/REDISENO_INTEGRA.md` | No re-ejecutado hoy |
| 5 | Sincronización principal↔hospital no instalada; producción sin tocar | `docs/docs/servidores-sedes.md` | Pendiente |
| 6 | 36 archivos duplicados `(1)`/`(2)` en la raíz de `frontend/` (copias de `package`, `angular.json`, etc.) | listado de directorio | Limpieza pendiente (no eliminar sin autorización) |
| 7 | `integra/` residual (sin git) | `git ls-files integra` vacío | Confirmar si borrar |
| 8 | Docs/skills con versiones o rutas desactualizadas (Angular 18, `integra/`, zod 3, `/365`) | ver `DECISIONS.md` ADR-009 | Corrección parcial en esta tarea; skills no modificadas |
| 9 | Claves demo versionadas en `backend/demo/accesos-demo.json` y claves de sellado demo en `.env.example` | `docs/BASE-COMPARTIDA.md`, `.env.example` | Aceptado como solo-desarrollo; **[POR CONFIRMAR]** que nada de eso se use en producción |
| 10 | Datos de negocio leídos de `assets/data/*.json` en alguna pantalla | CLAUDE.md lo llama deuda | Sin auditar |
| 11 | Mojibake en logs/mensajes de consola de `server.js` (codificación) | salida de lectura | Observado, no confirmado en runtime |
| 12 | Posible divergencia: endpoints de plantilla OVT/pre-declaración Excel del portal en docs de noviembre no hallados en rutas actuales | `cotizaciones.routes.js` | **[POR CONFIRMAR]** |
| 13 | Convenios: cuota inicial ≥ 30 % y ≤ 60 cuotas solo vistos en documentación | `ESTADO_ACTUAL_SISTEMA.md` | **[POR CONFIRMAR]** en `crearConvenio` |

## Pruebas — última evidencia conocida
- Docs del 3-dic: 234 casos backend y 124 frontend (Edge headless) del alcance Cotizaciones/Portal pasan; suite global backend con fallos previos (ver #3).
- Sincronización `origin/main` (`328bdb4`, 2026-12-09): `npx jest src/modules/validacion-planillas/sigep.test.js --no-coverage` pasó (1 suite, 4/4 pruebas).
- Escenarios de prueba Portal (`2026-12-09`): limpiadas las empresas previas (`1..9`), snapshot y scripts demo anteriores (`csc-cotizaciones-snapshot.json`, `completar-datos-empresas-demo.cjs`, `crear-empresa-bolivian-traffic.cjs`, `configurar-afiliacion-demo-2026.js`, `migrar-empresas-csc-integranet.js`), dejando únicamente las 3 empresas de prueba (`910-01-0001` coactivo, `910-01-0002` mora 1 mes, `910-01-0003` al día con pago pendiente) con respaldo re-exportado (`npm run db:exportar`: 3 empresas, 48 personas, 13 planillas, 12 recibos, 5 accesos INTEGRA, 3 accesos Portal). `portal-empleador-periodos.service.test.js`, `cotizaciones.routes.test.js`, `sigep.test.js` y `detalle-mora.service.test.js` verificados en verde.

## Contexto de esta sesión
Memoria persistente creada: `AGENTS.md` (actualizado), `docs/{SYSTEM_CONTEXT,ARCHITECTURE,DATABASE,BUSINESS_RULES,MODULES,UI_UX,PROJECT_STATE,DECISIONS}.md`, `.agents/rules/{frontend,backend,security,testing}.md`. Análisis de módulos no-Cotizaciones solo a nivel estructural.
