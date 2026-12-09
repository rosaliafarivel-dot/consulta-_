# Arquitectura

> Verificado el 2026-12-08. Referencias a archivos reales.

```mermaid
flowchart LR
  B["Navegador / Capacitor"] --> F["Frontend Angular 20 :4211"]
  F -->|"proxy /api /fhir /dicomweb"| A["Express :3011"]
  A --> P["Prisma 5"] --> D[("PostgreSQL")]
  A --> C["Cron: UFV mensual, cortes de mora, notificaciones de mora"]
  A --> H["Chromium local (Puppeteer Core) para PDF HTML"]
```

## Frontend (`frontend/`)
- **Stack** (`package.json`): Angular 20, Ionic 8 (`mode: 'md'`), Capacitor 8, TypeScript ~5.9, RxJS ~7.8, jsPDF, driver.js (tours), Leaflet, qrcode-generator. Pruebas Karma/Jasmine; ESLint angular-eslint.
- **NgModule, sin standalone** (`prefer-standalone: off`). Cada feature en `src/app/features/<x>/` con carga diferida; `PreloadAllModules`.
- **Capas** `src/app/`: `core/` (guards, interceptors, models, services, utils), `shared/` (`SharedModule`), `shell/` (layout autenticado), `features/` (34 módulos).
- **Rutas** (`app-routing.module.ts`): públicas `/login`, `/portal-empleador` (`data.paletaPortal`), `/verificar/documento/:uuid`; el resto bajo `AppShellComponent` con `AuthGuard` + `ModuloGuard` (módulos permitidos por rol vía `ModuloService`; si no se pueden consultar, deja pasar: decide el servidor). Rol `enfermeria_exclusiva` queda restringido a `/enfermeria`, `/landing`, `/perfil`. `**` → `/login`.
- **Estado**: servicios `providedIn: 'root'` con RxJS/signals (`ThemeService` usa `signal`); `PacienteContextoService` (paciente seleccionado, `BehaviorSubject`); `StorageService` (sesión, tema). Tiempo real de planillas: `tiempo-real-planillas.service.ts` (SSE).
- **HTTP**: `jwt.interceptor.ts`; `environment.apiUrl = '/api'`.
- **Datos estáticos**: `src/assets/data/*.json` y `assets/data/oms/`. `DataService.cargarJson/cargarLista` existe; **[POR CONFIRMAR]** qué pantallas aún lo usan para datos de negocio (CLAUDE.md lo califica de deuda).
- **IA/voz**: `deepseek.service.ts`, `voz.service.ts` (las claves ya no viven en el frontend; el backend las proxea por `/api/ia/*`, según `environment.example.ts`).
- Presupuestos de build: ver `angular.json` (error máx. 6 mb inicial / 36 kb estilos de componente).

## Backend (`backend/`)
- **Stack** (`package.json`): Express 4 (CommonJS), Prisma 5, bcrypt, jsonwebtoken, helmet, cors, morgan, multer, zod, node-cron, nodemailer, exceljs/xlsx, jspdf, pdf-lib, puppeteer-core, qrcode-generator. Pruebas Jest + Supertest.
- **Arranque**: `src/server.js` → cron UFV (día 10, 02:00), `principal.cargarDesdeBase`, `notificaciones-mora.scheduler`, `iniciarCortesMora()` (no en `NODE_ENV=test`), `UfvService.verificarYCompletarMesActual()`.
- **Pipeline** (`src/app.js`): helmet → cors (expone `X-Documento-UUID`, `X-Documento-Historico`, `Content-Disposition`) → json (16 MB solo en `declarar-en-linea`/`liquidacion/previsualizar` del portal) → morgan (omite validación de planillas por documentos de identidad) → `control-emision` (PDF en cotizaciones/portal) → `/api/health` y `/api/verificar/documento` (público) → `contextoSolicitud` → `auditoria` → `restringirEnfermeriaExclusiva` → routers → `notFoundHandler` → `errorHandler`.
- **Módulos**: `src/modules/<dominio>/` con `*.routes.js` / `*.controller.js` / `*.service.js`; Prisma vía `config/prisma-client.js`. Inventario en `MODULES.md`.
- **Errores**: `utils/api-error.js` (`ApiError`), `middleware/async-handler.js`; Prisma `P2025`→404, `P2002`→409.
- **Config**: `config/env.js` (exige `DATABASE_URL` y JWT; `PORT` por defecto 3000, el proyecto usa 3011; `CORS_ORIGIN` por defecto `http://localhost:4211`).
- **Interop**: `/fhir`, `/dicomweb`, `/interop/v1`, `/api/hl7`, `/api/api-tokens` (`middleware/api-token.js`).

## Autenticación y autorización
| Mecanismo | Detalle | Archivo |
|---|---|---|
| Login interno | `POST /api/auth/login`; bcrypt sobre `usuario.passwordHash`; exige `establecimientoId` activo; JWT con `sub, rolId, rolCodigo, establecimientoId` (+`alcanceDatos:'global_local'` para Servidor principal) | `modules/auth/auth.service.js` |
| `authJwt` | Valida Bearer; **rechaza tokens de portal con 403**; cabecera `x-integra-sede-operacion` obligatoria para sesión principal al escribir (excepto cotizaciones nacionales) | `middleware/auth-jwt.js` |
| `requireRole(...)` | RBAC por `rolCodigo` | idem |
| Portal | `POST /api/portal-empleador/auth` (N° patronal o NIT + contraseña, rate-limit); JWT HS256 `aud: portal-empleador`, 8 h; versión de acceso; cambio de contraseña obligatorio; `limitarEmpresa` aísla por empresa; `bloquearSiProcesoCoactivo` | `modules/gestion-planillas/acceso-portal.js` |
| Servidor principal | Sesión global solo rol `admin` y entorno habilitado | `config/servidor-principal-local.js` |
| Módulos por rol | Tablas de módulos/permisos; guard en cliente + API | `modules/modulos`, `permisos`, `roles` |

## Multi-sede y sincronización
Cada usuario opera en una sede elegida al login; hay filtros por sede (`middleware/sede-afiliacion.js`, `regional-afiliacion.js`, `sql-sede.js`) y catálogos en `backend/config/*.json`. Motor de sincronización en `backend/sincronizacion/` (con tests). Por `docs/docs/servidores-sedes.md`: **la sincronización principal↔hospital no está instalada ni activada**; producción no se modificó. **[POR CONFIRMAR]** topología productiva.

## Trazabilidad documental
Todo PDF oficial pasa por `modules/trazabilidad-documental/` (UUID, QR, SHA-256, versionado, expediente). Detalle: `docs/TRAZABILIDAD_DOCUMENTAL.md`. Verificador público: `GET /api/verificar/documento/:uuid`.

## Tiempo real
SSE en `gestion-planillas/tiempo-real.js`; endpoints `/api/portal-empleador/eventos` y `/cambios`, y eventos de ventanilla en `/api/cotizaciones/gestion-planillas`.
