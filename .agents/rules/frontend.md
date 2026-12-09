---
trigger: glob
globs: "**/frontend/src/**/*.ts, **/frontend/src/**/*.html, **/frontend/src/**/*.scss"
description: "Reglas del frontend Angular 20 + Ionic 8 de INTEGRA."
---

# Reglas de frontend (`frontend/`)

Contexto completo: `docs/ARCHITECTURE.md`, `docs/UI_UX.md`, `docs/MODULES.md`. El frontend vigente es `frontend/` (no `integra/`).

- **NgModule, sin standalone.** Cada feature vive en `src/app/features/<x>/` con su módulo lazy y rutas registradas en `app-routing.module.ts`; importa `SharedModule`.
- **Ionic `mode: 'md'`.** No cambiar el modo.
- **Español** en nombres de dominio, textos y campos (`srs_usuario`, `estaSesionActiva`).
- **Rutas:** públicas solo `/login`, `/portal-empleador`, `/verificar/documento/:uuid`. Lo demás va bajo `AppShellComponent` con `AuthGuard` + `ModuloGuard`. Una ruta nueva de módulo requiere registrar el módulo en la tabla de módulos del backend (permisos por rol).
- **HTTP:** servicios en `core/services/` sobre `environment.apiUrl` (`/api`); interceptor JWT existente. Modelos tipados en `core/models/`; sin `any` en importes, estados ni DTOs.
- **RxJS:** toda suscripción se cancela (`takeUntil`, `take(1)`, `async` o `DestroyRef`). Evitar dobles clics y respuestas atrasadas en acciones que escriben.
- **Datos:** no leer `assets/data/*.json` para datos de negocio (es deuda); solo catálogos estáticos (`assets/data/oms/`).
- **UI:** usar tokens semánticos (`--surface-*`, `--text-*`, `--status-*`, `--action-*`), nunca hex nuevos. Verificar claro y oscuro. Portal y verificador usan `_paleta-portal.scss`; no mezclar con `tema-integra`. Si cambias el fondo general, actualiza `assets/tema-inicial.js`.
- **PDF oficiales:** no generar PDF "oficial" solo en cliente; deben pasar por el motor de trazabilidad del backend. Las vistas previas se rotulan como borrador.
- **Cotizaciones/Portal:** los cálculos legales (10 %, 3 %, SMN 3.300, mora) los fija el backend; el cliente solo previsualiza. No duplicar fórmulas sin test. Reglas en `docs/BUSINESS_RULES.md`.
- **Secretos:** no leer ni imprimir `environment.ts`/`environment.prod.ts`; plantilla: `environment.example.ts`.
- **Archivos duplicados** `(1)`/`(2)` en la raíz de `frontend/`: no editarlos ni usarlos.
- **Pruebas:** specs junto al código; ver `.agents/rules/testing.md`.
