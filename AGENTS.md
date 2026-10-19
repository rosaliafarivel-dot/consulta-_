# Integra 2.0 — Agent Guide

All commands run from `integra/` (the repo root has no `package.json`).

## Commands

| Command | What it does |
|---|---|
| `npm start` | Dev server on port **4211** (`--allowed-hosts all`, host `0.0.0.0`) |
| `npm run build` | Production build to `www/` (git-ignored — `.gitignore` has `/www`) |
| `npm run watch` | Rebuild on change, development config |
| `npm test` | Karma + Jasmine 5 in Chrome, watches (`singleRun: false`). No CLI filter — use `fdescribe`/`fit`. CI: `ng test --configuration=ci` |
| `npm run lint` | ESLint via angular-eslint (`.ts` + `.html`) |
| `bash start.sh` | Serves `www/` on port **4203** via `npx serve` |

## Project structure

```
integra/
├── src/
│   ├── app/
│   │   ├── core/       # AuthGuard, models (10), services (21)
│   │   ├── features/   # 15 lazy-loaded NgModules
│   │   ├── shared/     # SharedModule barrel + 15 shared components/directives
│   │   ├── shell/      # Auth'd layout (AppShell, AppBar, NavRail, …)
│   │   └── home/       # Standalone module (not wired in routing)
│   └── assets/data/    # 20 static JSON files — the "database"
├── capacitor.config.ts # appId: bo.gob.rmx.integra, webDir: www
├── angular.json        # prefix: app, sourceRoot: src, inlineStyleLanguage: scss
└── www/                # build output (git-ignored)
```

## Architecture

- **NgModule-based** (`@angular-eslint/prefer-standalone: off`). No standalone components.
- **Ionic 8** forced to Material Design: `IonicModule.forRoot({ mode: 'md' })`.
- **Locale**: `es` — all model fields, UI text, and vocabulary in Spanish (e.g. `srs_usuario`, `rls_id`, `estaSesionActiva`).
- **Routing**: lazy-loaded with `PreloadAllModules`. `/login` is the only public route; all others wrapped in `AppShellComponent` behind `AuthGuard` (redirects to `/login` if no stored session).
- **SharedModule** (`shared/`) is the import barrel for features — re-exports `CommonModule`, `IonicModule`, `FormsModule`, `ReactiveFormsModule`, `HttpClientModule`, `RouterModule`, plus 15 shared components/directives (data table, stat cards, form field, page scaffold, mask directive, etc.).

## Data layer — no backend

The app has **no server API**. All data is static JSON in `src/assets/data/` (20 files: `usuarios.json`, `medicos.json`, `asegurados.json`, `reservas.json`, etc.). `DataService.cargarJson<T>(archivo)` / `cargarLista<T>(archivo, propiedad)` (`core/services/data.service.ts`) wraps `HttpClient.get` to load them. Writes/mutations exist only in-memory for the session — nothing persists past reload.

Auth (`AuthService.iniciarSesion`) scans `usuarios.json` linearly for matching `srs_usuario`/`srs_contrasena`/`srs_estado === 'activo'`, then looks up the role in `roles.json`. Session state (with locally generated base64 token) is stored via `StorageService`; `AuthGuard`/`estaSesionActiva()` checks for that stored session.

Adding new feature data: add/extend a JSON file in `assets/data/`, a model in `core/models/`, a service in `core/services/` wrapping `DataService`.

## Cross-module state

`PacienteContextoService` (`core/services/paciente-contexto.service.ts`) holds the currently selected patient (`PacienteContexto` with clinical alerts) in a `BehaviorSubject`, exposed as `paciente$` + synchronous `pacienteActual` getter. Any module reads it to render the persistent patient header. It does not wrap `DataService` — it's pure in-memory state.

## Config quirks

- `www/` is git-ignored (`/www` in `integra/.gitignore`), not committed.
- Environment replacement: `environment.ts` → `environment.prod.ts` for production builds.
- Production budgets: initial 2mb/5mb, anyComponentStyle 6kb/20kb.
- CI config available (`"ci"` in angular.json — disables progress and watch, `singleRun` on tests).
- TypeScript strict mode, Angular strict templates, `useDefineForClassFields: false`.
- Spec files co-located next to source (`*.spec.ts`). No e2e tests.
