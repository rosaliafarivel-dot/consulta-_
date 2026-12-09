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
- Recibos institucionales (`2026-12-09`): habilitada la vista previa opcional y emisión de ambos recibos (`Recibo de Ingreso Oficial` y `Recibo de Pago de Aportes`) tanto en la revisión individual como en la consolidada para declaraciones del Portal ([gestion.service.js](backend/src/modules/gestion-planillas/gestion.service.js), [operaciones.js](backend/src/modules/gestion-planillas/operaciones.js), [gestion.routes.js](backend/src/modules/gestion-planillas/gestion.routes.js), [planillas.page.ts](frontend/src/app/features/cotizaciones/planillas/planillas.page.ts), [revision-operacion.component.ts](frontend/src/app/features/cotizaciones/planillas/revision-operacion.component.ts)); los botones de previsualización existen, pero aprobar ya no exige previsualizar previamente. Formato tabular y validaciones de [recibos-institucionales.js](backend/src/modules/gestion-planillas/recibos-institucionales.js) alineados al Excel oficial.
- Cierre directo de aprobación individual (`2026-12-09`): eliminada la validación redundante `recibos_desactualizados` en `gestion.service.js` `decidir` (donde el incremento previo de `revision` en `transaccion()` provocaba `409` al aprobar tras previsualizar). La aprobación ejecuta todo el cierre (`DecisionGestion`, `DeclaracionGestion`, `PlanillaSalarios`, `ReciboGestion`, ambos PDF oficiales en `DocumentoEmitido`, `MatrizControlAportes` y `EventoGestion`) dentro de `prisma.$transaction`.
- Visor documental y limpieza de vista previa de recibos (`2026-12-09`): corregido `gestion.service.js` (`archivo`, `documentosPortal`) para validar `operaciones.contextoExpediente` solo cuando se envía `operacionId` (evitando bloqueos `409` al previsualizar en solo lectura); eliminado el atributo `sandbox` de `<iframe *ngIf="v.mime === 'application/pdf'">` en [planillas.page.html](frontend/src/app/features/cotizaciones/planillas/planillas.page.html) que bloqueaba el visor PDF en Edge/Chromium; normalizado MIME/firmas de adjuntos y agregada previsualización modal para los recibos institucionales emitidos; eliminados los botones de zoom/manipulación visual (`Reducir`, `Ajustar al ancho`, `Ampliar` / `Ajustar a ventana`) en la vista previa de recibos ([planillas.page.html](frontend/src/app/features/cotizaciones/planillas/planillas.page.html), [revision-operacion.component.html](frontend/src/app/features/cotizaciones/planillas/revision-operacion.component.html)). Verificado hoy: `gestion.service.test.js`, `recibos-institucionales.test.js`, `reglas.test.js`, `cotizaciones.routes.test.js`, `portal-empleador-periodos.service.test.js`, `sigep.test.js` (`6` suites, `59/59`), `ng lint` en `src/app/features/cotizaciones/planillas/**/*` (`0` errores), `planillas.page.spec.ts` + `seguimiento-planillas.component.spec.ts` en Edge headless y simulación con rollback sobre `NTC-LP-26-000022` en PostgreSQL local.

## Contexto de esta sesión
Memoria persistente creada: `AGENTS.md` (actualizado), `docs/{SYSTEM_CONTEXT,ARCHITECTURE,DATABASE,BUSINESS_RULES,MODULES,UI_UX,PROJECT_STATE,DECISIONS}.md`, `.agents/rules/{frontend,backend,security,testing}.md`. Análisis de módulos no-Cotizaciones solo a nivel estructural.
