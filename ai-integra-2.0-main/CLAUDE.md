# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

All commands run from `integra/` (the repo root has no `package.json`).

## Commands

| Command | What it does |
|---|---|
| `npm start` | Dev server on port **4211** (`--allowed-hosts all`, host `0.0.0.0`; port set in `vite.config.js`) |
| `npm run build` | Production build to `www/` (git-ignored — `/www` in `integra/.gitignore`) |
| `npm run watch` | Rebuild on change, development config |
| `npm test` | Karma + Jasmine 5 in Chrome, watches (`singleRun: false`). No CLI filter — use `fdescribe`/`fit`, or `ng test --include='**/auth.service.spec.ts'` to narrow the compiled set. CI: `ng test --configuration=ci` |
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
│   └── assets/data/    # 31 static JSON files — the "database"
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

## Data layer — no backend

The app has **no server API**. All data is static JSON in `src/assets/data/` (30 files: `usuarios.json`, `medicos.json`, `asegurados.json`, `reservas.json`, etc.). `DataService.cargarJson<T>(archivo)` / `cargarLista<T>(archivo, propiedad)` (`core/services/data.service.ts`) wraps `HttpClient.get` to load them, and every domain service builds on `DataService` rather than calling `HttpClient` directly. Writes/mutations exist only in-memory for the session — nothing persists past reload, so check a service before assuming a "save" sticks.

Auth (`AuthService.iniciarSesion`) scans `usuarios.json` linearly for a matching `srs_usuario`/`srs_contrasena`/`srs_estado === 'activo'`, then looks up the role in `roles.json`. Session state (with a locally generated token) is stored via `StorageService`; `AuthGuard`/`estaSesionActiva()` just check for that stored session.

Adding new feature data: add/extend a JSON file in `assets/data/`, add a model in `core/models/`, add/extend a service in `core/services/` wrapping `DataService`.

**Exception — real external APIs**: `DeepseekService` (`core/services/deepseek.service.ts`) calls the DeepSeek chat API to extract SOAP-note fields from a consult transcript, and `VozService` (`core/services/voz.service.ts`) records audio via `MediaRecorder`/`getUserMedia` and sends it to OpenAI's Whisper API for transcription (chosen over the browser's `SpeechRecognition` because that depends on Google's embedded keys and fails in Brave/Chromium/Firefox). Both read keys from `environment.ts` (`environment.deepseek`, `environment.openai`) and are used together in the `consulta-externa` feature's dictation flow. These are the only two services that call `HttpClient` against a real remote endpoint rather than a local JSON asset.

## Cross-module state

`PacienteContextoService` (`core/services/paciente-contexto.service.ts`) is the exception to the "every service wraps `DataService`" rule: it holds no static data and instead keeps the currently selected patient (`PacienteContexto`, with clinical `AlertaClinica[]`) in a `BehaviorSubject`, exposed as `paciente$` plus a synchronous `pacienteActual` getter. Any feature module (consulta, farmacia, laboratorio…) reads it to render the persistent patient header and avoid re-entering the CI. Treat it as `providedIn: 'root'` shared state, not per-feature data.

## Config quirks

- `www/` is git-ignored, not committed — a fresh checkout has no build output until `npm run build` runs.
- Environment replacement: `environment.ts` → `environment.prod.ts` for production builds. Both hold live `deepseek`/`openai` API keys; `environment.example.ts` is the template to copy. `.gitignore` lists both real files as ignored going forward, but they are still tracked from before that rule was added — don't assume they're safe to print or paste elsewhere.
- Production budgets: initial 2mb/5mb, anyComponentStyle 6kb/20kb.
- CI config available (`"ci"` in `angular.json` — disables progress and watch, `singleRun` on tests).
- TypeScript strict mode, Angular strict templates, `useDefineForClassFields: false`.
- Spec files co-located next to source (`*.spec.ts`). No e2e tests.
