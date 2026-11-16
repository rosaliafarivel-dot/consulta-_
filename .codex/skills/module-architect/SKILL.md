---
name: module-architect
description: Define cómo integrar nuevos módulos con la arquitectura existente en Angular 18 (NgModule lazy-loading, Ionic md mode, AppShell, SharedModule) y Backend Express/Prisma. Úsalo para diseñar la arquitectura, acoplamiento, stores, inyección de dependencias y flujo de datos.
---

# Skill: Module Architect (Arquitecto de Módulos)

Esta skill rige los principios de arquitectura e integración de componentes en **INTEGRA 2.0**, garantizando consistencia, bajo acoplamiento y alta cohesión. Es compatible tanto con **Antigravity** como con **Codex**.

---

## 1. Principios Arquitectónicos de INTEGRA 2.0

### A. Frontend (Angular 18 + Ionic 8 MD)
- **NgModule-based (`@angular-eslint/prefer-standalone: off`):** No usar componentes standalone. Cada funcionalidad reside en su propio `FeatureModule` con enrutamiento lazy-load (`PreloadAllModules`).
- **Modo Material Design Forzado:** Ionic configurado en `IonicModule.forRoot({ mode: 'md' })`.
- **SharedModule Barrel:** Todo `FeatureModule` debe importar `SharedModule` (`src/app/shared/shared.module.ts`), el cual re-exporta `CommonModule`, `IonicModule`, `FormsModule`, `ReactiveFormsModule`, `HttpClientModule`, `RouterModule` y los 15 componentes compartidos (tablas, scaffolds, tarjetas estadísticas, directivas de máscaras).
- **Inyección de Dependencias Limpia:** Servicios de dominio provistos en `root` (`providedIn: 'root'`) cuando gestionan estado global o cache, o provistos a nivel de módulo cuando su ciclo de vida está atado a la pantalla.
- **Manejo de Estado Reactivo:** Uso de RxJS (`BehaviorSubject`, `Observable`), evitando memory leaks cancelando suscripciones con `takeUntil(this.destroy$)` o mediante el pipe `async`.
- **Integración con el Shell:** Módulos médicos/administrativos internos se montan dentro de `AppShellComponent` protegidos por `AuthGuard`. Portales externos (ej. `/portal-empleador`) viven en rutas aisladas con su propio layout.

### B. Backend (Node.js / Express + Prisma ORM)
- **Estructura Modular:** Cada dominio vive en `backend/src/modules/<dominio>/`:
  - `<dominio>.routes.js`: Definición de endpoints con middlewares de validación.
  - `<dominio>.controller.js`: Recepción de request, validación de parámetros y respuesta HTTP estructurada.
  - `<dominio>.service.js`: Lógica de negocio pura, orquestación y transacciones Prisma.
- **Acceso a Datos:** Exclusivamente mediante la instancia centralizada de Prisma Client (`src/prisma.js`), utilizando transacciones `$transaction` para operaciones atómicas.

---

## 2. Directrices de Integración
Al diseñar un nuevo módulo:
1. **Definir la Frontera del Módulo:** Aislar las responsabilidades. Los componentes de vista no deben contener lógica financiera ni consultas directas; deben delegar en un servicio específico.
2. **Contratos DTO y Modelos de Dominio:** Crear las interfaces TypeScript en `integra/src/app/core/models/<dominio>.model.ts` reflejando fielmente la estructura del backend.
3. **Manejo Desacoplado de Datos:** Si el backend no está disponible o el sistema corre en modo local, prever soporte híbrido o fallback a los JSON estáticos de `src/assets/data/`.
4. **Navegación y Rutas:** Registrar la ruta en `src/app/app-routing.module.ts` con carga perezosa (`loadChildren: () => import('./features/...').then(m => m.FeatureModule)`).

---

## 3. Checklist de Arquitectura
- [ ] ¿El nuevo módulo respeta la regla de NO usar componentes standalone?
- [ ] ¿Importa `SharedModule` en lugar de importar componentes compartidos uno por uno?
- [ ] ¿Las suscripciones RxJS se limpian adecuadamente en `ngOnDestroy`?
- [ ] ¿Los nombres de rutas, variables y componentes siguen las convenciones del proyecto (en español o estándar institucional)?
- [ ] ¿El backend aísla la lógica en `.service.js` y mantiene el controlador delgado?
