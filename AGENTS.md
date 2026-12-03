# Integra 2.0 (`integranet` + Cotizaciones y Portal CSC) — Agent Guide

Frontend commands run from `frontend/` and backend commands run from `backend/`.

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

## Reglas Institucionales de Cotizaciones (CSCyRA & ASUSS)

El subsistema de cotizaciones y planillas salariales se rige bajo la Ley Nº 924, D.S. Nº 25714, R.A. ASUSS Nº 035/2026 y el Reglamento Interno de Cotizaciones de la CSCyRA:

1. **Tasa de Aporte Patronal General:**
   - 10% obligatorio sobre el Total Ganado de los dependientes del Sector Activo.
   - Base de cálculo: Haber Básico + Bono de Antigüedad + Producción + Frontera + Horas Extras + Dominicales + Otros Bonos cotizables (excluye aguinaldo).

2. **Regla de Nivelación al Salario Mínimo Nacional (SMN):**
   - Parámetro legal: Ninguna cotización patronal en salud de trabajadores activos (excluye rentistas al 3%) puede calcularse con un Haber Básico inferior al SMN fijado por el Gobierno Central (valor vigente: **Bs 3.300,00**).
   - Condición de evaluación: `haberBasico < 3.300` (aplica siempre que el Haber Básico sea menor a Bs 3.300, incluso si los bonos hacen que `totalGanado >= 3.300`).
   - Fórmulas por trabajador:
     - Planilla General (Tabla 1): Se cotiza el 10% sobre el `Total Ganado` real (`aporteBase10 = totalGanado * 0.10`).
     - Subtabla de Nivelación SMN (Tabla 2): Se calcula la diferencia `(3.300 - Haber Básico)` y se cobra el 10% adicional sobre dicha diferencia (`aporteDiferencia10 = diferenciaSmn * 0.10`).
     - Consolidado: `aporteTotalTrabajador = aporteBase10 + aporteDiferencia10` (ej. HB = 2.500 + Bonos = 1.000 $\rightarrow$ TG = 3.500 $\rightarrow$ 350 + 80 = **Bs 430,00**).

3. **Ciclo Transaccional y Código Único de Trámite (CUT):**
   - **Portal del Empleador (`/portal-empleador`):**
     - Aislado del shell médico/interno de INTEGRA.
     - Autenticación con Número Patronal CSC (ej. `730-01-0046`) y cambio obligatorio de contraseña en primer login.
     - Flujo 100% digital en grilla web y salida exclusiva en PDF (sin importación ni descarga de Excel/CSV OVT): selección de período con clonación automática/padrón $\rightarrow$ grilla editable MinTrabajo y Subtabla SMN reactiva $\rightarrow$ liquidación FORM-COT-01 y emisión de Código CUT.
     - Al confirmar declaración se emite la Proforma con Código CUT y el PDF Unificado de Trámite.
   - **Ventanilla de Cotizaciones INTEGRA (`/cotizaciones/planillas`):**
     - El funcionario busca el trámite por CUT o N° Patronal.
     - Coteja el depósito bancario físico (Banco, N° Comprobante, Fecha, Monto).
     - Si el depósito es exacto: Aprueba, sella y emite Recibo Oficial con sello digital.
     - Si hay saldo faltante por ajustes de último momento: Aprueba el pago parcial y el sistema emite automáticamente una **Boleta Complementaria** por la diferencia sin trabar la recepción.
   - **Matriz de Control de Aportes (`/cotizaciones/matriz`):**
     - Cronograma anual de 12 meses con semáforo (`AL DÍA`, `PRE-LIQUIDADA`, `EN MORA`).
     - Cálculo de intereses BCB, mantenimiento de valor UFV y multa del 10% sobre interés (D.S. 25714 / Ley 2434) ante retrasos posteriores al último día hábil del mes siguiente.

## Skills Especializadas del Proyecto (Compatibles con Antigravity y Codex)

El repositorio incluye 10 skills modulares en `.agents/skills/` y `.codex/skills/` para estandarizar el desarrollo entre colaboradores que usen **Antigravity** o **Codex**:

| Skill | Nivel | Propósito / Activación |
|---|---|---|
| `module-planner` | ⭐⭐⭐⭐⭐ | Analiza y planifica nuevos módulos antes de desarrollarlos (historias de usuario, DTOs, fases). |
| `module-architect` | ⭐⭐⭐⭐⭐ | Define cómo integrar nuevos módulos con la arquitectura existente (Angular NgModule, Ionic MD, Express/Prisma). |
| `api-integration` | ⭐⭐⭐⭐⭐ | Conexión con APIs y servicios (endpoints Express, clientes HTTP Angular, DTOs, manejo de errores). |
| `database-management` | ⭐⭐⭐⭐⭐ | Gestión de BD PostgreSQL con Prisma ORM (modelos en `schema.prisma`, migraciones, transacciones ACID). |
| `testing-qa` | ⭐⭐⭐⭐⭐ | Pruebas automatizadas y aseguramiento de calidad (`ng test --configuration=ci`, Karma/Jasmine, tests API). |
| `code-review` | ⭐⭐⭐⭐ | Revisión de código, detección de malas prácticas, memory leaks RxJS, control de tipos estrictos. |
| `security-audit` | ⭐⭐⭐⭐ | Auditoría de permisos, RBAC, autenticación bcrypt/JWT, AuthGuard y protección de datos patronales. |
| `documentation` | ⭐⭐⭐ | Documentación técnica en Markdown, especificación de endpoints y diagramas Mermaid. |
| `refactoring` | ⭐⭐⭐ | Refactorización de código sin alterar su comportamiento, respaldada siempre por tests en verde. |
| `git-workflow` | ⭐⭐⭐ | Gestión de ramas (`main`, `develop`, `feat/*`), commits semánticos y sincronización de remotos. |

### Cómo invocar las skills:
- **En Antigravity:** Indicar en el prompt `"Usa la skill <nombre-skill>"`, usar el prefijo `@skill:<nombre-skill>`, o solicitar la tarea directamente (activación automática por contexto).
- **En Codex:** Mencionar la skill explícitamente en el prompt (`"Usa module-architect para..."` o `"Como testing-qa, valida..."`). Codex leerá la definición correspondiente en `.codex/skills/<nombre-skill>/SKILL.md` o las directivas de este `AGENTS.md`.

## Trazabilidad documental obligatoria

Todo nuevo módulo o funcionalidad que genere documentos PDF oficiales deberá utilizar obligatoriamente el motor centralizado de trazabilidad documental. Está prohibido implementar mecanismos de emisión oficial que omitan el registro documental, UUID, QR, SHA-256, versionado y asociación al expediente correspondiente.

Consulta [Trazabilidad documental](docs/TRAZABILIDAD_DOCUMENTAL.md) para integrar plantillas, validar el alcance del emisor y comprobar la cobertura de las rutas. Las vistas previas se identifican como borradores. Los PDF históricos y respaldos externos se recuperan en sus bytes originales.

## Protocolo Automático Post-Pull (Obligatorio para IAs)

Siempre que un usuario solicite hacer `git pull` o descargar la nueva integración (`integranet` + Cotizaciones y Portal del Empleador), la IA debe ejecutar automáticamente después del `git pull`:

```bash
cd backend
npm install
npx prisma generate
# Si es la primera sincronización con la base integrada de integranet + 11 empresas demo 2026:
npm run db:restaurar
# En actualizaciones incrementales posteriores:
npx prisma migrate deploy
```

Y para el frontend (ahora ubicado en `frontend/` en reemplazo de `integra/`):

```bash
cd ../frontend
npm install
```


