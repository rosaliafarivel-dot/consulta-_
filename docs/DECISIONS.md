# Registro de decisiones (ADR)

> Decisiones **evidenciadas en código o documentación del repo**, registradas retroactivamente el 2026-12-08. Cada entrada cita su fuente. Las motivaciones no documentadas se marcan **[POR CONFIRMAR]**. Nuevas decisiones: añadir al final con el formato de la plantilla.

## Plantilla
```
## ADR-NNN — Título
Fecha: AAAA-MM-DD · Estado: Propuesta | Aceptada | Reemplazada por ADR-X
Contexto · Decisión · Consecuencias · Archivos afectados · Pruebas ejecutadas
```

## ADR-001 — Monorepo con backend Express/Prisma y frontend Angular/Ionic
Estado: Aceptada. Backend en `backend/` (CommonJS, puerto 3011) y frontend en `frontend/` (puerto 4211, proxy `/api`). Fuente: `README.md`, `package.json`, `proxy.conf.json`. La carpeta `integra/` es histórica y no se usa.

## ADR-002 — Angular con NgModule (sin standalone) e Ionic en modo Material
Estado: Aceptada. `prefer-standalone: off`, `IonicModule.forRoot({ mode: 'md' })`. Fuente: `AGENTS.md`, `app-routing.module.ts`. Consecuencia: todo componente nuevo pertenece a un módulo de feature que importa `SharedModule`.

## ADR-003 — Estados como `String`, no enums de Prisma
Estado: Aceptada con una excepción (`EstadoDocumentoEmitido`). Fuente: `CLAUDE.md`, `schema.prisma`. Los estados se validan con constantes en el service.

## ADR-004 — Dos tokens JWT separados (interno y portal)
Estado: Aceptada. Portal: `aud: portal-empleador`, `rolCodigo: PORTAL_EMPLEADOR`; `authJwt` rechaza tokens de portal con 403; el portal limita por `empresaId`. Fuente: `middleware/auth-jwt.js`, `gestion-planillas/acceso-portal.js`. Consecuencia: ninguna ruta interna acepta sesión patronal y viceversa.

## ADR-005 — Respuesta uniforme `{ data }` / `{ error:{code,message} }`
Estado: Aceptada. Fuente: `middleware/error-handler.js`, `app.js` (`/api/health`).

## ADR-006 — Motor central de trazabilidad documental obligatorio
Estado: Aceptada. UUID, QR, SHA-256, versionado, expediente; `control-emision` bloquea PDF no clasificados; prueba de arquitectura en Jest. Fuente: `docs/TRAZABILIDAD_DOCUMENTAL.md`, `AGENTS.md`. Prohibido emitir PDF oficial por otra vía.

## ADR-007 — Sesión por sede y "Servidor principal" restringido a admin
Estado: Aceptada. La sede de sesión se elige al login (no la histórica del usuario); sesión `global_local` exige rol `admin`, entorno habilitado y cabecera `x-integra-sede-operacion` al escribir. Fuente: `auth.service.js`, `auth-jwt.js`, `config/servidor-principal-local.js`.

## ADR-008 — Dos paletas visuales aisladas (INTEGRA vs Portal)
Estado: Aceptada. Fuente: `docs/REDISENO_INTEGRA.md`, `_paleta-integra.scss`, `_paleta-portal.scss`, `tema-inicial.js`.

## ADR-009 — Corrección de documentación desactualizada (esta tarea)
Estado: Aceptada (2026-12-08). `AGENTS.md` y `CLAUDE.md` declaraban "sin backend/JSON como base de datos", `integra/`, 15 módulos, "sin Excel" y "sin enums". Se actualizó `AGENTS.md` con notas verificadas y se creó `docs/` como memoria. Alcance no modificado: `CLAUDE.md`, `ESTADO_ACTUAL_SISTEMA.md`, `.agents/skills/*`, `.codex/skills/*` (conservados; se anotan discrepancias en `PROJECT_STATE.md`). **[POR CONFIRMAR]** si el equipo quiere sincronizarlos.

## ADR-010 — Segmentación Portal Público/Privado y convalidación para públicas
Estado: Aceptada. Fuente: `docs/PORTAL-PUBLICO-Y-RECTIFICACIONES.md`, `docs/segmentacion-portal-empleador.md`. Empresas públicas: validación/conciliación XLSX contra Afiliaciones; privadas: flujo digital sin Excel obligatorio. Contradice la frase "sin Excel" de `AGENTS.md` (ver ADR-009).

## ADR-011 — Rectificación por versión en vez de duplicar declaración
Estado: Aceptada. `DeclaracionGestion.revision`, historial interno y PDF anterior "sustituido". Fuente: migración `20261207120000_rectificar_declaracion_observada`, docs anteriores. **[POR CONFIRMAR]**: la migración está modificada sin commitear.

## ADR-012 — Mora con cortes diarios inmutables y congelamiento jurídico
Estado: Aceptada. `CorteMora`, `CongelamientoMora`, evaluación 00:05 `America/La_Paz`. Fuente: `docs/mora-2026.md`, `mora.scheduler.js`.

## ADR-013 — Base demo compartida versionada con claves de solo desarrollo
Estado: Aceptada con riesgo. Fuente: `docs/BASE-COMPARTIDA.md`. Las claves demo son públicas dentro del repo; JWT y contraseña de PostgreSQL se generan por equipo. Prohibido usarlas contra producción.

## ADR-014 — Arranque local con `migrate deploy` + `db push`
Estado: Aceptada con riesgo. Fuente: `scripts/iniciar-local.ps1` (comentario: esquema con modelos sin migración versionada; sin `--accept-data-loss`). **[POR CONFIRMAR]** plan para versionar esas migraciones.

## ADR-015 — Integración nativa de Fichaje (`mdl_id = 41`) sin iframe ni acoplamiento de rutas en Consulta Externa
Estado: Aceptada (2026-12-14). `FichajeModule` se registra con `mdl_id = 41` (preservando `mdl_id = 40` de Cotizaciones y Mora), reutiliza vistas nativas de `ReservaVistasModule` y `PersonalSaludVistasModule` en lugar de `fichaje-main` (`:3012`), sincroniza su flujo con Consulta Externa mediante `fichaje_estado` compartido en `reservas` (`ESPERA_SIGNOS` → `ESPERA_CONSULTORIO` → `EN_CONSULTA` → `FINALIZADA`) y traspasa el contexto clínico vía `PacienteContextoService`, sin condicionales `router.url.startsWith('/fichaje/')` dentro de Consulta Externa. Verificado: `20261214170000_fichaje_nativo_integrado`, pruebas Jest (`4` suites, `28/28`) y `tsc -p tsconfig.app.json --noEmit` (`0`).
