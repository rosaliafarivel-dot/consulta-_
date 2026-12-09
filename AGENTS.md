# Integra 2.0 (`integranet` + Cotizaciones y Portal CSC) — Agent Guide

**Punto de entrada para cualquier agente de IA.** Lee este archivo primero y luego solo los documentos que correspondan a tu tarea (carga bajo demanda). Estado verificado contra el código el **2026-12-08**; lo no verificado está marcado **[POR CONFIRMAR]** en `docs/`.

Frontend: `frontend/` (Angular 20 + Ionic 8). Backend: `backend/` (Express + Prisma + PostgreSQL). La carpeta `integra/` es **residual** (no está en git): no la uses ni la edites.

## Qué documento consultar según la tarea

| Si vas a… | Lee primero |
|---|---|
| Entender el sistema, carpetas, arranque local | `docs/SYSTEM_CONTEXT.md` |
| Tocar arquitectura, auth, rutas, middlewares, multi-sede | `docs/ARCHITECTURE.md` |
| Cambiar esquema Prisma, migraciones, consultas | `docs/DATABASE.md` + regla `.agents/rules/backend.md` |
| Cambiar cálculos, mora, SMN, estados, Portal público/privado | `docs/BUSINESS_RULES.md` |
| Localizar un módulo/pantalla/endpoint | `docs/MODULES.md` |
| Cambiar UI, estilos, temas, componentes | `docs/UI_UX.md` + `.agents/rules/frontend.md` |
| Saber qué está pendiente, riesgos, pruebas conocidas | `docs/PROJECT_STATE.md` |
| Entender por qué se decidió algo | `docs/DECISIONS.md` |
| Emitir/modificar PDF oficiales | `docs/TRAZABILIDAD_DOCUMENTAL.md` (obligatorio) |
| Seguridad, permisos, secretos | `.agents/rules/security.md` |
| Escribir/ejecutar pruebas | `.agents/rules/testing.md` |
| Mora / Detalle Mora | `docs/mora-2026.md` |
| Portal público, convalidación, rectificaciones | `docs/PORTAL-PUBLICO-Y-RECTIFICACIONES.md`, `docs/segmentacion-portal-empleador.md`, `docs/validacion-planillas-portal.md` |
| Ventanilla de planillas | `docs/GESTION-PLANILLAS.md` |
| Ejecutar localmente / base compartida demo | `docs/ejecucion-local.md`, `docs/BASE-COMPARTIDA.md` |
| Sedes y sincronización | `docs/docs/servidores-sedes.md`, `deploy/sedes/LEEME.md` |

> `ESTADO_ACTUAL_SISTEMA.md` (13-nov-2026) y `CLAUDE.md` son **históricos/parciales**; si contradicen el código o `docs/`, manda el código. Reglas Antigravity: `.agents/rules/` (`frontend` y `backend` por `glob`; `security` y `testing` por `model_decision`).

## Commands

Frontend desde `frontend/`, backend desde `backend/`. Shell Windows: PowerShell 5.1 (sin `&&`; usa `;`).

| Command | What it does |
|---|---|
| `npm start` (frontend) | Dev server **4211** (`--host 0.0.0.0 --allowed-hosts all`, proxy `/api` → 3011) |
| `npm run build` | Producción a `www/` (git-ignored) |
| `npm run watch` | Rebuild en cambios |
| `npm test` | Karma + Jasmine 5, watch. CI: `npx ng test --configuration=ci` |
| `npm run lint` | ESLint angular-eslint |
| `npm run dev` (backend) | API **3011** con nodemon; `npm start` sin nodemon |
| `npm test` (backend) | Jest + Supertest |
| `npx prisma migrate deploy` / `npm run prisma:deploy` | Aplica migraciones sin reset |
| `iniciar-local.cmd` (raíz) | Arranque local completo (PostgreSQL 5433, restaura demo si BD vacía, migra, inicia ambos) |
| `bash start.sh` (frontend) | Sirve `www/` en 4203 |

## Estructura

```
PortEmpleador/
├── backend/        # src/{app.js,server.js,config,middleware,modules/<dominio>,services,utils,integrations}, prisma/, seed/, scripts/, sincronizacion/, demo/, config/
├── frontend/       # src/app/{core,shared,shell,features/<34 módulos>}, src/theme, src/assets, src/environments
├── scripts/        # arranque local (.ps1/.cjs)
├── deploy/         # sedes, sincronización
├── docs/           # documentación (ver tabla arriba)
└── .agents/        # skills/ y rules/ de Antigravity
```

## Architecture (resumen; detalle en `docs/ARCHITECTURE.md`)

- **NgModule-based** (`@angular-eslint/prefer-standalone: off`). Sin componentes standalone.
- **Ionic 8** forzado a Material Design: `IonicModule.forRoot({ mode: 'md' })`.
- **Locale `es`**: modelos, UI y vocabulario en español (`srs_usuario`, `rls_id`, `estaSesionActiva`).
- **Routing**: lazy-loaded con `PreloadAllModules`. Públicas: `/login`, `/portal-empleador`, `/verificar/documento/:uuid`. El resto, bajo `AppShellComponent` con `AuthGuard` + `ModuloGuard` (módulos por rol).
- **SharedModule** es el barrel de features (re-exporta Common, Ionic, Forms, ReactiveForms, HttpClient, Router y los componentes/directivas compartidos).
- **Backend**: `src/modules/<dominio>/{routes,controller,service}.js`; solo el service usa Prisma; respuesta `{ data }` o `{ error:{code,message} }` (`ApiError` + `asyncHandler`).
- **BD**: PostgreSQL vía Prisma (276 modelos, 102 migraciones). Prefijo de columna por tabla en modelos históricos (`@map`); estados como `String` (1 enum: `EstadoDocumentoEmitido`).
- **Auth**: JWT interno (`authJwt`, bcrypt) y JWT separado del Portal (`aud: portal-empleador`). El token de portal no sirve en rutas internas.
- **Datos**: la aplicación **sí tiene backend y base PostgreSQL**. Los JSON de `frontend/src/assets/data/` son semilla/catálogos estáticos (p. ej. tablas OMS), no la base de datos; usarlos para datos de negocio es deuda. (La versión anterior de esta guía afirmaba lo contrario; está superada.)
- Agregar una feature: modelo Prisma + migración, módulo en `backend/src/modules/`, semilla si debe sobrevivir a un reset, modelo en `frontend/src/app/core/models/`, servicio en `core/services/`, feature module lazy.

## Cross-module state

`PacienteContextoService` (`core/services/paciente-contexto.service.ts`) mantiene el paciente seleccionado (`PacienteContexto` con alertas clínicas) en un `BehaviorSubject` (`paciente$` + getter `pacienteActual`); no habla con el backend.

## Config quirks

- `www/` y `.env*` están git-ignorados; `environment.ts`/`environment.prod.ts` son locales (plantilla: `environment.example.ts`, `apiUrl: '/api'`). **Nunca leer ni imprimir secretos.**
- Presupuestos de build en `angular.json`. TypeScript estricto, plantillas estrictas, `useDefineForClassFields: false`.
- Specs `*.spec.ts` junto al código (33); pruebas backend `*.test.js` (113). No hay e2e.
- En la raíz de `frontend/` hay archivos duplicados `(1)`/`(2)`: ignorarlos (deuda de limpieza).

## Reglas Institucionales de Cotizaciones (CSCyRA & ASUSS)

El subsistema de cotizaciones y planillas salariales se rige bajo la Ley Nº 924, D.S. Nº 25714, R.A. ASUSS Nº 035/2026 y el Reglamento Interno de Cotizaciones de la CSCyRA. Detalle verificado en `docs/BUSINESS_RULES.md`.

1. **Tasa de Aporte Patronal General:**
   - 10% obligatorio sobre el Total Ganado de los dependientes del Sector Activo (rentistas/pasivos: 3%).
   - Base de cálculo: Haber Básico + Bono de Antigüedad + Producción + Frontera + Horas Extras + Dominicales + Otros Bonos cotizables (excluye aguinaldo).

2. **Regla de Nivelación al Salario Mínimo Nacional (SMN):**
   - Parámetro legal: Ninguna cotización patronal en salud de trabajadores activos (excluye rentistas al 3%) puede calcularse con un Haber Básico inferior al SMN fijado por el Gobierno Central (valor vigente: **Bs 3.300,00**).
   - Condición de evaluación: `haberBasico < 3.300` (aplica siempre que el Haber Básico sea menor a Bs 3.300, incluso si los bonos hacen que `totalGanado >= 3.300`).
   - Fórmulas por trabajador:
     - Planilla General (Tabla 1): `aporteBase10 = totalGanado * 0.10`.
     - Subtabla de Nivelación SMN (Tabla 2): `diferenciaSmn = 3.300 - Haber Básico`; `aporteDiferencia10 = diferenciaSmn * 0.10`.
     - Consolidado: `aporteTotalTrabajador = aporteBase10 + aporteDiferencia10` (ej. HB = 2.500 + Bonos = 1.000 → TG = 3.500 → 350 + 80 = **Bs 430,00**).

3. **Ciclo Transaccional y Código Único de Trámite (CUT):**
   - **Portal del Empleador (`/portal-empleador`):**
     - Aislado del shell interno de INTEGRA.
     - Autenticación con Número Patronal CSC (ej. `730-01-0046`) o NIT y cambio obligatorio de contraseña en primer login.
     - Flujo digital en grilla web con salida en PDF: selección de período (correlatividad, clonación/padrón) → grilla editable y Subtabla SMN reactiva → liquidación FORM-COT-01 y emisión del código de trámite (formato `NTC-<REGIONAL>-<AA>-<correlativo>`).
     - **Nota de verificación (2026-12-08):** las empresas **públicas** (`tipoEmpleador = PUBLICO`) deben pasar por validación/convalidación XLSX de planilla salarial contra Afiliaciones antes de declarar; las **privadas** conservan el flujo digital sin Excel obligatorio. La versión anterior decía "sin importación de Excel" para todos los casos. Ver `docs/PORTAL-PUBLICO-Y-RECTIFICACIONES.md`.
     - Una declaración OBSERVADA puede rectificarse con control de versiones.
     - Al confirmar se emite la Proforma con código y el PDF Unificado de Trámite.
   - **Ventanilla de Cotizaciones INTEGRA (`/cotizaciones/planillas`):**
     - El funcionario busca el trámite por CUT/NTC o N° Patronal.
     - Coteja el depósito bancario (Banco, N° Comprobante, Fecha, Monto).
     - Depósito exacto: aprueba, sella y emite Recibo Oficial con sello digital.
     - Saldo faltante: aprueba el pago parcial y el sistema emite una **Boleta Complementaria** por la diferencia.
   - **Reportes y Matriz (`/cotizaciones/reportes-generales`, antes `/cotizaciones/matriz`):**
     - Matriz anual de 12 meses con semáforo; Kárdex, Estado de ingresos y Detalle Mora.
     - Mora: actualización UFV + interés BCB (`tasa/360`, por defecto 0,0999) + multa del 10% sobre el interés (D.S. 25714 / Ley 2434) tras el último día hábil del mes siguiente; sanción 1% mensual por presentación tardía; gastos judiciales 3% con la Nota de Cargo. *(Versiones anteriores citaban `/365`; el código usa `/360`.)*

## Skills Especializadas del Proyecto (Compatibles con Antigravity y Codex)

El repositorio incluye 10 skills modulares en `.agents/skills/` y `.codex/skills/` (más `integra-portal`, que aplica a cambios funcionales y QA de INTEGRA/Portal):

> [!WARNING]
> Algunas skills aún dicen "Angular 18", rutas `integra/…` o "fallback a JSON". Sus principios aplican, pero **las rutas y versiones reales están en este archivo y en `docs/`** (`frontend/`, Angular 20, `config/prisma-client.js`).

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
- **En Codex:** Mencionar la skill explícitamente en el prompt (`"Usa module-architect para..."` o `"Como testing-qa, valida..."`). Codex leerá `.codex/skills/<nombre-skill>/SKILL.md` o las directivas de este `AGENTS.md`.

## Trazabilidad documental obligatoria

Todo nuevo módulo o funcionalidad que genere documentos PDF oficiales deberá utilizar obligatoriamente el motor centralizado de trazabilidad documental. Está prohibido implementar mecanismos de emisión oficial que omitan el registro documental, UUID, QR, SHA-256, versionado y asociación al expediente correspondiente.

Consulta [Trazabilidad documental](docs/TRAZABILIDAD_DOCUMENTAL.md) para integrar plantillas, validar el alcance del emisor y comprobar la cobertura de las rutas. Las vistas previas se identifican como borradores. Los PDF históricos y respaldos externos se recuperan en sus bytes originales.

## Restricciones permanentes para agentes

- No leer ni reproducir `.env*` (salvo `*.example`), `environment.ts`/`environment.prod.ts`, `integra.sql`, `.local/`, `backend/uploads/`, `backend/demo/accesos-demo.json` ni credenciales/datos personales reales. Ver `.agents/rules/security.md`.
- No conectar a producción; no ejecutar comandos destructivos (`migrate reset`, `--accept-data-loss`, `db:restaurar`, `seed*`, `git reset --hard`, borrados masivos) sin autorización explícita.
- No editar migraciones ya commiteadas/aplicadas; crear una nueva.
- Excluir del análisis y de búsquedas `node_modules/`, `www/`, `dist/`, `.angular/`, `integra/`, `tmp/`, `.local/`.
- Antes de cambios amplios (múltiples módulos, esquema, reglas legales): presentar un plan y esperar aprobación.

## Protocolo de mantenimiento del contexto (obligatorio tras cada cambio)

Al terminar de implementar o modificar algo, antes de dar la tarea por cerrada:

1. **Identifica los cambios** (`git status`/`git diff --stat`): archivos, módulos, endpoints, modelos, reglas, UI.
2. **Actualiza la documentación afectada** si el cambio es relevante (tabla siguiente). No dupliques: enlaza a `docs/`.
3. **Registra decisiones** arquitectónicas o de negocio nuevas en `docs/DECISIONS.md` (ADR: contexto, decisión, consecuencias, archivos, pruebas).
4. **Actualiza `docs/PROJECT_STATE.md`**: qué se implementó, pendientes, riesgos y fecha.
5. **Verifica coherencia doc ↔ código**: cifras (modelos, migraciones, módulos), rutas, comandos y reglas citadas siguen siendo ciertas; si algo quedó inválido, corrígelo o márcalo **[POR CONFIRMAR]**.
6. **Informa los resultados de las pruebas**: comandos ejecutados, totales, fallos preexistentes vs nuevos y lo que no pudo ejecutarse (ver `.agents/rules/testing.md`). Si no ejecutaste pruebas, dilo.

| Si cambias… | Actualiza |
|---|---|
| Rutas, middlewares, auth, arranque, multi-sede | `docs/ARCHITECTURE.md` (y `SYSTEM_CONTEXT.md` si cambian comandos/puertos) |
| `schema.prisma`, migraciones, semillas | `docs/DATABASE.md` (conteos de modelos/migraciones) |
| Fórmulas, tasas, estados, flujos de Portal/Mora/Ventanilla | `docs/BUSINESS_RULES.md` y las reglas institucionales de este archivo |
| Módulos, pantallas, endpoints | `docs/MODULES.md` |
| Estilos, tokens, temas, componentes compartidos | `docs/UI_UX.md` |
| Nuevo PDF oficial | `docs/TRAZABILIDAD_DOCUMENTAL.md` (inventario) |
| Reglas de codificación, seguridad, pruebas | `.agents/rules/*.md` |
| Cualquier cambio relevante | `docs/PROJECT_STATE.md`, y `docs/DECISIONS.md` si hubo decisión |

Cuando una cifra de este archivo cambie (modelos, migraciones, módulos, pruebas), corrígela aquí en el mismo cambio. Mantén este archivo bajo 24 KB; el detalle va en `docs/`.

## Protocolo Automático Post-Pull (Obligatorio para IAs)

Siempre que un usuario solicite hacer `git pull` o descargar la nueva integración (`integranet` + Cotizaciones y Portal del Empleador), la IA debe ejecutar automáticamente después del `git pull`:

```bash
cd backend
npm install
npx prisma generate
# Si es la primera sincronización con la base integrada de integranet + 3 empresas de prueba 2026:
npm run db:restaurar
# En actualizaciones incrementales posteriores:
npx prisma migrate deploy
```

Y para el frontend (ubicado en `frontend/` en reemplazo de `integra/`):

```bash
cd ../frontend
npm install
```
