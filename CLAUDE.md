# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

All commands run from `integra/` (the repo root has no `package.json`).

## Commands

| Command | What it does |
|---|---|
| `npm start` | Dev server on port **4211** (`--allowed-hosts all`, host `0.0.0.0`; port set in `vite.config.js`) |
| `npm run build` | Production build to `www/` (git-ignored — `/www` in `integra/.gitignore`) |
| `npm run watch` | Rebuild on change, development config |
| `npm test` | Karma + Jasmine 5 in Chrome, watches (`singleRun: false`). No CLI filter — use `fdescribe`/`fit`, or `ng test --include='**/auth.service.spec.ts'` to narrow the compiled set. CI: `ng test --configuration=ci`. Este servidor no tiene X ni Chrome de escritorio: `CHROME_BIN=~/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome ng test --configuration=ci --browsers=ChromeHeadlessCI` |
| `cd backend && npm run dev` / `npx jest` | API en el puerto **3011** / tests del backend |
| `cd backend && npx prisma migrate dev` | Migración. **Antes de un `migrate reset`, revisar qué tablas no tienen semilla** — lo que no siembra `seed/seed.js` se pierde |
| `npm run lint` | ESLint via angular-eslint (`.ts` + `.html`) |
| `bash start.sh` | Serves `www/` on port **4203** via `npx serve` |

## Project structure

```
integra/
├── src/
│   ├── app/
│   │   ├── core/       # AuthGuard, models (11), services (27)
│   │   ├── features/   # 17 lazy-loaded NgModules
│   │   ├── shared/     # SharedModule barrel + shared components/directives/services/validators
│   │   ├── shell/      # Authenticated layout (AppShellComponent, app bar, nav rail, …)
│   │   └── home/       # Standalone module — not wired into app-routing.module.ts
│   └── assets/data/    # JSON de semilla + catálogos estáticos (OMS), NO la base de datos
├── capacitor.config.ts # appId: bo.gob.rmx.integra, webDir: www
├── angular.json        # prefix: app, sourceRoot: src, inlineStyleLanguage: scss
└── www/                # build output (git-ignored)
```

## Architecture

- **NgModule-based** (`@angular-eslint/prefer-standalone: off`). No standalone components.
- **Ionic 8** forced to Material Design: `IonicModule.forRoot({ mode: 'md' })`.
- **Locale**: `es` — all model fields, UI text, and domain vocabulary are in Spanish (e.g. `srs_usuario`, `rls_id`, `estaSesionActiva`).
- **Routing**: lazy-loaded with `PreloadAllModules`. `/login` is the only public route; every other feature route is a child of `AppShellComponent` behind `AuthGuard`, which redirects to `/login` if there's no stored session. Feature modules: `afiliacion`, `almacenes`, `asuss`, `configurar`, `consulta-externa`, `emergencias`, `farmacia`, `historia-clinica`, `imagenologia`, `internacion`, `laboratorio`, `landing`, `personal-salud`, `quirurgico`, `reserva-fichas`, `seguridad`, `uti`, plus `auth` (login only, outside the shell).
- **SharedModule** (`shared/`) is the import barrel for features — re-exports `CommonModule`, `IonicModule`, `FormsModule`, `ReactiveFormsModule`, `HttpClientModule`, `RouterModule`, plus shared components (data table, stat cards/rows, form field, page scaffold, patient header, status chip, empty/loading/success states, master-detail, section card) and a mask directive.

## Data layer — Express + Prisma + PostgreSQL

El proyecto **sí tiene backend**: `backend/` (Node + Express + Prisma + PostgreSQL), fuera de
`integra/`. Se monta en `/api` y cada dominio vive en `backend/src/modules/<dominio>/` con el
trío `*.routes.js` / `*.controller.js` / `*.service.js`; sólo el service habla con Prisma.
Los servicios del frontend llaman a `environment.apiUrl` con `HttpClient`.

Convenciones que hay que respetar:
- **Prefijo de columna por tabla** en `schema.prisma` (`per_`, `afl_`, `rsr_`, `ntc_`, `cod_`,
  `fgi_`, `fob_`, `fpe_`, `fof_`…) vía `@map`, con `@@map` para el nombre de la tabla. En el
  código JS/TS los campos van en camelCase; el prefijo es sólo el nombre físico.
- **Sin enums de Prisma**: los estados son `String` más una constante en el código.
- Todo Json que entra se pasa por un **normalizador con whitelist** en el service (modelo:
  `odontologia.service.js`, `fichas-especialidad/fichas.service.js`).
- Errores con `ApiError` + `asyncHandler`; la respuesta siempre es `{ data }` o `{ error }`.

Auth es JWT (`/api/auth/login`, `authJwt` como middleware), con `bcrypt` sobre
`usuarios.password_hash`. `AuthGuard`/`estaSesionActiva()` del cliente sólo miran la sesión
guardada por `StorageService`.

**Los JSON de `src/assets/data/` ya no son la base de datos.** Siguen ahí como *semilla* —
`backend/seed/seed.js` los lee — y como catálogos estáticos que nunca cambian (p. ej. las
tablas LMS de la OMS en `assets/data/oms/`, que carga `DataService.cargarJson`). Si una
pantalla lee un JSON para datos de negocio, es deuda, no el patrón.

Agregar datos de una feature nueva: modelo en `backend/prisma/schema.prisma` + migración,
módulo en `backend/src/modules/`, función en `backend/seed/seed.js` (**obligatoria**: lo que
no tiene semilla se pierde en el próximo `migrate reset`), modelo en `integra/core/models/` y
servicio en `integra/core/services/`.

**APIs externas reales**: `DeepseekService` (`core/services/deepseek.service.ts`) llama a la
API de DeepSeek para extraer los campos SOAP de una transcripción, y `VozService`
(`core/services/voz.service.ts`) graba con `MediaRecorder`/`getUserMedia` y manda el audio a
Whisper de OpenAI (se eligió sobre `SpeechRecognition` del navegador porque ésa depende de
claves embebidas de Google y falla en Brave/Chromium/Firefox). Ambos leen las claves de
`environment.ts` y se usan juntos en el dictado de `consulta-externa`.

## Cross-module state

`PacienteContextoService` (`core/services/paciente-contexto.service.ts`) no habla con el backend: mantiene the currently selected patient (`PacienteContexto`, with clinical `AlertaClinica[]`) in a `BehaviorSubject`, exposed as `paciente$` plus a synchronous `pacienteActual` getter. Any feature module (consulta, farmacia, laboratorio…) reads it to render the persistent patient header and avoid re-entering the CI. Treat it as `providedIn: 'root'` shared state, not per-feature data.

## Config quirks

- `www/` is git-ignored, not committed — a fresh checkout has no build output until `npm run build` runs.
- Environment replacement: `environment.ts` → `environment.prod.ts` for production builds. Both hold live `deepseek`/`openai` API keys; `environment.example.ts` is the template to copy. `.gitignore` lists both real files as ignored going forward, but they are still tracked from before that rule was added — don't assume they're safe to print or paste elsewhere.
- Production budgets: initial 2mb/5mb, anyComponentStyle 6kb/20kb.
- CI config available (`"ci"` in `angular.json` — disables progress and watch, `singleRun` on tests).
- TypeScript strict mode, Angular strict templates, `useDefineForClassFields: false`.
- Spec files co-located next to source (`*.spec.ts`). No e2e tests.
