# UX/UI

> Verificado en `frontend/src/theme/*`, `global.scss`, `app/core/services/theme.service.ts`, `assets/tema-inicial.js` y `docs/REDISENO_INTEGRA.md` (2026-12-08). Contrastes y recorridos visuales citados provienen de ese documento (no re-medidos).

## Plataforma
Ionic 8 forzado a Material Design (`mode: 'md'`), SCSS (`inlineStyleLanguage: scss`), tipografía base `-apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto…` (`--font-family-base`, `variables.scss`; fuentes Inter en `assets/fonts/inter`).

## Dos identidades visuales aisladas
| Identidad | Dónde aplica | Archivo | Mecanismo |
|---|---|---|---|
| **INTEGRA** (institucional naranja/beige) | Shell interno y `/login` | `theme/_paleta-integra.scss` | Clase `tema-integra` en `<html>` |
| **Portal / Verificador** (paleta cálida propia) | `app-portal-empleador`, `app-verificar-documento`, `ion-alert.portal-alerta`, `ion-toast.portal-aviso` | `theme/_paleta-portal.scss` | Selector `:where(...)` + `data.paletaPortal` en la ruta; el rediseño de INTEGRA **no** la modifica |

`tema-inicial.js` resuelve `tema-integra` y modo oscuro **antes de Angular** según la ruta (`portal-empleador` y `verificar/documento` ⇒ sin `tema-integra`); `ThemeService.aplicarPaletaIntegra` lo sincroniza al navegar.

## Temas claro/oscuro/automático
- `ThemeService`: tipo `Tema = 'claro' | 'oscuro' | 'auto'`; preferencia en `StorageService` clave `integra_tema`; oscuro = clase `ion-palette-dark` en `<html>` (activa tokens oscuros y `palettes/dark.class.css`). `auto` sigue `prefers-color-scheme`. Sincroniza `<meta name="theme-color">` y StatusBar nativa.
- Color de arranque: INTEGRA `#F3EFE7`/`#221C17` (claro/oscuro); Portal `#F5F3F8`/`#16121F` (en `tema-inicial.js`). Si cambias el fondo general, actualiza `tema-inicial.js` (instrucción de `docs/REDISENO_INTEGRA.md`).

## Tokens
Capas de `variables.scss`: `--ref-*` (referencia) → semánticos `--brand-*`, `--status-*`, `--surface-*`, `--text-*`, `--border-*`, `--focus-ring`, `--elevation-*` → `--ion-*` y alias `--app-*`. **Usar tokens semánticos, no hex.**

**INTEGRA (`_paleta-integra.scss`):** naranja `#EE7901`, profundo `#221C17`, secundario `#2C241D`, superficie `#31271F`, crema `#FFE7CD`, hueso `#F3EFE7`, beige `#E7DFD4`, tenue `#746354`, contraste `#C46000`. Acción principal: `--action-fill` (naranja) con `--action-text` (oscuro); foco: `--focus-color`.

**Portal (`_paleta-portal.scss`, claro):** `--brand-primary #974600`, `--brand-primary-strong #883C00`, `--brand-secondary #66503D`, `--surface-canvas #F3EFE7`, `--gestion-accion #EE7901`; estados `--status-success #256047`, `-warning #795114`, `-danger #9E3236`, `-info #315B79`.

**Estados globales:** `--status-success|warning|danger|info` (+`-soft`) y `--status-cobro #B45309` (afiliación).

## Componentes y estilos reutilizables
- Layout (`shell/`): `app-shell`, `app-bar`, `nav-rail`, `bottom-tab-bar`, `module-nav`, `module-tab-bar`, `breadcrumbs`, `global-patient-search`.
- `shared/` (barrel `SharedModule`): `data-table`, `page-scaffold`, `section-card`, `stat-card`, `stat-row`, `status-chip`, `form-field`, `select-buscable`, `paginador`, `master-detail`, `empty-state`, `loading-state`, `success-inline`, `patient-header`, `usuario-avatar`, `modulo-menu`, `dictado-voz`, fichas clínicas, `odontograma`, `grafico-lineas`, directiva `mask`, servicios `confirm`, `toast`, `push-notification`, generadores PDF, `clinical.validators`.
- SCSS globales: `_gestion.scss` (Cotizaciones/Mora), `_liquid-glass.scss` (cristal moderado en barras/modales), `_material-acceso.scss` (`flotante`/`panel`, con fallback sólido sin `backdrop-filter` o con "reducir transparencias"), `_seleccion.scss`, `_tour-popover.scss` (driver.js).
- Tablas mantienen superficie sólida y scroll interno. Selección identificada por borde, no solo color.

## Reglas al crear pantallas
1. Reutilizar `SharedModule` y tokens `surface-*`, `text-*`, `border-*`, `status-*`, `action-*`.
2. Verificar claro y oscuro; Portal: verificar que no use la paleta INTEGRA y viceversa.
3. Estados de carga/vacío/error/permisos; no depender solo del color; foco visible; etiquetas visibles.
4. Móvil: probar 375 px; las grillas con scroll localizado.
5. Texto sobre naranja institucional es oscuro (contraste 5,91:1 reportado).
6. Vistas previas de PDF se marcan como borrador (ver trazabilidad).

## Flujos UX documentados
- Portal: guía interactiva (driver.js), asistente por períodos, grilla salarial con subtabla SMN, liquidación, confirmación con CUT/NTC, mis declaraciones con documentos y versiones, menú diferenciado público/privado.
- Ventanilla: bandeja, visor de expediente, checklist, cotejo, aprobación con recibo, seguimiento en tiempo real.
- Mora: tablero con tarjetas y dona (prioridad congelamiento → informe → cobro → aviso → plan de pagos → mora inicial), histórico por corte, modales "liquid glass".
- Referencias: `docs/diseno-ui-gestion-planillas.md`, `docs/portal-empleador-rediseno.md`, `.agents/skills/integra-portal/references/ux-ui.md`.

## Pendientes conocidos (según `docs/REDISENO_INTEGRA.md`)
Excepción Ionic `onAriaChanged` en Afiliación/Empresas; sin pruebas de navegador de sesiones patronales autenticadas, envío de notificaciones ni rendimiento en equipos institucionales.
