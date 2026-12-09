# Contexto del sistema INTEGRA

> Verificado contra el código el 2026-12-08 (lectura estática). Lo no verificado figura como **[POR CONFIRMAR]**.

## Qué es
INTEGRA 2.0 es el sistema hospitalario y administrativo de la Caja de Salud de Caminos y R.A. (CSCyRA). Incluye módulos clínicos y administrativos más el subsistema financiero de **Cotizaciones, Mora y Portal del Empleador**. Fuente: `docs/STACK_Y_HERRAMIENTAS_INTEGRA.md` (visión), `backend/src/app.js` y `frontend/src/app/app-routing.module.ts` (alcance real).

## Superficies de usuario
| Superficie | Ruta | Usuario | Autenticación |
|---|---|---|---|
| INTEGRA interno | `/login` → shell (`/landing`, `/cotizaciones`, …) | Funcionarios, por rol y sede | JWT interno |
| Portal del Empleador | `/portal-empleador` | Empresa cotizante (N° patronal o NIT) | JWT de portal (`aud: portal-empleador`) |
| Verificador documental | `/verificar/documento/:uuid` | Público | Ninguna (datos mínimos) |
| App Android | Capacitor (`bo.gob.rmx.integra`) | Funcionarios | JWT interno **[POR CONFIRMAR uso real]** |

## Repositorio (monorepo)
| Carpeta | Contenido |
|---|---|
| `backend/` | API Express + Prisma + PostgreSQL (puerto 3011) |
| `frontend/` | Angular 20 + Ionic 8 (puerto 4211, proxy `/api`, `/fhir`, `/dicomweb`) |
| `scripts/` | Arranque local (`iniciar-local.ps1`, `servicios-locales.cjs`, `preparar-entorno-frontend.cjs`) |
| `deploy/` | SQL y guías de sedes (`deploy/sedes/`), sincronización (`deploy/sincronizacion/`) |
| `docs/` | Documentación (ver índice en `AGENTS.md`) |
| `.agents/` | Skills y reglas de Antigravity |
| `integra/` | **Residual**: no está en git; contiene solo `node_modules`/`www`/`.angular`. No usar. |
| `respaldo/`, `tmp/`, `.local/`, `outputs/`, `video/` | Auxiliares/locales; no analizados |

## Operación local
- Arranque: `iniciar-local.cmd` → `scripts/iniciar-local.ps1` (levanta PostgreSQL propio en 5433, crea BD `integra`, restaura respaldo compartido si está vacía, `prisma migrate deploy` + `db push --skip-generate`, arranca backend y frontend). Ver `docs/BASE-COMPARTIDA.md`, `docs/ejecucion-local.md`.
- Alternativa: `iniciar-integra.bat` (`npm run dev` + `ionic serve`).
- El backend arranca con `PORTAL_ACCESOS_DEMO=1` desde `servicios-locales.cjs` (accesos demo solo locales).
- Variables: plantilla `backend/.env.example`; frontend `frontend/src/environments/environment.example.ts` (`apiUrl: '/api'`). Nunca leer/imprimir `.env` ni `environment*.ts` reales.

## Convenciones globales
- Idioma: español en UI, modelos y vocabulario del dominio.
- Respuesta API: éxito `{ data }`, error `{ error: { code, message } }`.
- Multi-sede: la sesión interna lleva `establecimientoId`; ver `docs/ARCHITECTURE.md`.

## Mapa de documentación
Arquitectura: `ARCHITECTURE.md` · Datos: `DATABASE.md` · Reglas: `BUSINESS_RULES.md` · Módulos: `MODULES.md` · UI: `UI_UX.md` · Estado: `PROJECT_STATE.md` · Decisiones: `DECISIONS.md`.
