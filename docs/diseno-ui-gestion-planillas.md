# Guía de Diseño UI — Pestaña Gestión de Planillas (INTEGRA 2.0)

> **Propósito:** Especificación completa de colores (fondos, textos, bordes, estados en **modo claro** y **modo oscuro**), tokens CSS, tipografía, radios y anatomía de componentes de la pestaña **Gestión de Planillas** (`app-planillas` + `app-seguimiento-planillas` + `app-revision-operacion`) dentro del módulo de **Cotizaciones y Mora** de **INTEGRA 2.0**, lista para entregar a otra IA y replicar la estética exactamente en otro módulo.

---

## 1. Arquitectura de Colores (Tema Institucional INTEGRA)

El diseño de **Gestión de Planillas** combina:
1. Tokens base en `frontend/src/theme/variables.scss` (`:root` y `.ion-palette-dark`).
2. Paleta institucional de INTEGRA en `frontend/src/theme/_paleta-integra.scss` (`:root.tema-integra`).
3. Mapeo operativo en `frontend/src/theme/_gestion.scss` (que conecta los alias `--ref-*` con los tokens semánticos `--surface-*`, `--text-*`, `--border-*` y `--status-*` según el tema activo).

### 1.1. Paleta Exacta — Modo Claro (`:root.tema-integra:not(.ion-palette-dark)`)

| Token semántico | Valor Hex / CSS | Uso principal en Gestión de Planillas |
|---|---|---|
| `--surface-canvas` (`--ref-neutral-050`) | `#F3EFE7` *(Hueso)* | Fondo general del lienzo (`ion-content`), bloques `.economia`, acordeones `.documento`, filas de grupo `.grupo-institucion`, mensajes `.exito`/`.error` |
| `--surface-raised` (`--ref-white`) | `#FCF7EF` *(Crema claro)* | Tarjetas `.panel`, `.filtros`, `.tabla-scroll`, inputs, selects, botones estándar, modales |
| `--surface-sunken` (`--ref-neutral-100`) | `#E7DFD4` *(Beige)* | Fondo del contenedor `.pestanas`, cabecera fija de tabla `thead th`, botones deshabilitados, badges neutros `.etiqueta`, `.estado.resuelta` |
| `--surface-alt` (`--gestion-hover`) | `#EFE3D5` | Fondo al pasar el cursor (`:hover`) en filas de tabla y botones |
| `--border-subtle` (`--ref-neutral-200`) | `#D5C7B8` | Bordes de `.panel`, `.filtros`, `.tabla-scroll`, `th`/`td`, acordeones `.documento` |
| `--border-control` (`--ref-neutral-300`) | `#8E705B` | Bordes de `button`, `input`, `select`, `textarea` y sugerencias |
| `--text-primary` (`--ref-neutral-950`, `--ref-neutral-800`) | `#221C17` *(Café profundo)* | Texto principal, `h1`/`h2`/`h3`, valores `<dd>`, contadores KPI, celdas `td` |
| `--text-secondary` (`--ref-neutral-600`, `--ref-neutral-700`) | `#68584A` | `.eyebrow`, subtítulos, labels, `<dt>`, `<small>`, `.ayuda`, pestañas inactivas |
| `--text-tertiary` (`--ref-neutral-500`) | `#746354` | Placeholders y texto de botones/inputs `:disabled` |
| `--gestion-accion` / `--brand-accent` | `#EE7901` *(Naranja institucional)* | Botón de acción principal, barra de progreso `<progress>` |
| `--gestion-en-accion` | `#221C17` | Texto sobre `--gestion-accion` |
| `--brand-primary` / `--gestion-enlace` | `#A84B00` | Enlaces, pestaña activa, foco (`--focus-color: #C46000`) |
| `--brand-primary-soft` / `--gestion-seleccion` | `#FFE7CD` *(Crema)* | Fondo de pestaña activa (`[aria-current="page"]`), tarjeta KPI seleccionada (`[aria-pressed="true"]`) |
| `--status-info` (`--ref-blue-800`, `--ref-blue-700`) | `#225CA1` | Textos `.primario`, total destacado `.total dd`, borde del buscador `.buscador input`, botones `.abrir` / `.mas-filtros` |
| `--status-info-soft` (`--ref-blue-050`) | `#EAF1FE` | Fondo de KPI por defecto, fila seleccionada `.fila-seleccionada`, banner `.seleccion-periodos`, badge `.etiqueta.excepcional` |
| `--status-success` (`--ref-green-700`) | `#04724D` | Texto/icono de aprobado, `.aceptar-documento`, `.plazos span`, `.exito` |
| `--status-success-soft` (`--ref-green-050`) | `#E5F4EE` | Fondo de `.estado.aprobada`, `.etiqueta.aprobado`, KPI `.indicador-exito`, `.aceptar-documento` |
| `--status-warning` (`--ref-amber-700`) | `#9A5B00` | Texto/icono pendiente, `.advertencia`, `.historial-borrador` |
| `--status-warning-soft` (`--ref-amber-050`) | `#FBF1E0` | Fondo de `.estado` (pendiente por defecto), `.etiqueta.pendiente`, KPI `.indicador-alerta` |
| `--status-danger` (`--ref-red-700`) | `#B42318` | Texto/borde de error, `.mora`, `.rechazar`, `.rechazar-documento` |
| `--status-danger-soft` (`--ref-red-050`) | `#FDEBE9` | Fondo de `.estado.rechazada`, `.etiqueta.rechazado`, `.plazos .mora`, KPI `.indicador-mora`, `.rechazar-documento` |
| `--brand-secondary` (`--ref-teal-800`) | `#0F766E` | Indicador de conexión en tiempo real (`.sincronizacion`) |

### 1.2. Paleta Exacta — Modo Oscuro (`:root.tema-integra.ion-palette-dark`)

| Token semántico | Valor Hex / CSS | Uso en Modo Oscuro |
|---|---|---|
| `--surface-canvas` | `#221C17` | Fondo general del lienzo (`ion-content`) y bloques `.economia` / `.documento` |
| `--surface-raised` | `#31271F` | Tarjetas `.panel`, `.filtros`, `.tabla-scroll`, inputs, botones, modales |
| `--surface-sunken` | `#2C241D` | Contenedor `.pestanas`, `thead th`, botones deshabilitados, badges neutros |
| `--surface-elevated` | `#3D3127` | Superficies elevadas / dropdowns |
| `--surface-alt` | `#493A2D` | Hover de filas y botones (`--gestion-hover`) |
| `--border-subtle` | `#59483B` | Bordes de paneles, tablas y tarjetas |
| `--border-strong` | `#89705B` | Bordes destacados |
| `--border-control` | `#AA8D73` | Bordes de inputs, selects y botones |
| `--text-primary` | `#F3EFE7` | Texto principal, títulos, valores y celdas |
| `--text-secondary` | `#E7DFD4` | Subtítulos, labels, `<dt>`, pestañas inactivas |
| `--text-tertiary` | `#C6AE98` | Placeholders y texto deshabilitado |
| `--brand-primary` | `#FFA14A` | Enlaces, pestaña activa, foco |
| `--brand-primary-soft` | `rgba(255, 161, 74, 0.14)` | Fondo de selección (`--gestion-seleccion`) |
| `--status-info` / `--status-info-soft` | `#9BBEFF` / `rgb(155 190 255 / 14%)` | Información, total destacado, buscador, fila seleccionada |
| `--status-success` / `--status-success-soft` | `#34B892` / `rgba(52, 184, 146, 0.16)` | Estados aprobados / al día |
| `--status-warning` / `--status-warning-soft` | `#E0A11B` / `rgba(224, 161, 27, 0.16)` | Estados pendientes / advertencias |
| `--status-danger` / `--status-danger-soft` | `#F87166` / `rgba(248, 113, 102, 0.16)` | Estados rechazados / mora / errores |
| `--brand-secondary` | `#2DD4BF` | Indicador `.sincronizacion` |

### 1.3. Sombras y Velo
- **Modo Claro:** `--gestion-sombra: 0 6px 16px rgb(34 28 23 / 9%);` y `--gestion-velo: rgb(34 28 23 / 62%);`
- **Modo Oscuro:** `--gestion-sombra: 0 6px 16px rgba(0, 0, 0, 0.40), 0 1px 3px rgba(0, 0, 0, 0.28);` y `--gestion-velo: rgb(22 15 10 / 76%);`

---

## 2. CSS Listo para Copiar (Tokens + Radios + Base)

Si la otra IA va a crear un módulo nuevo fuera de este repo, puede partir directamente de este bloque de tokens:

```scss
:root {
  --font-family-base: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif;

  // Radios concéntricos del módulo
  --planillas-radio-control: 12px;     // Botones, inputs, selects
  --planillas-radio-desplegable: 16px; // Pestañas, acordeones, dropdowns, bloques internos
  --planillas-radio-panel: 20px;       // Tarjetas KPI, paneles, tabla, modales

  // Superficies y texto (Modo Claro INTEGRA)
  --surface-canvas: #F3EFE7;
  --surface-raised: #FCF7EF;
  --surface-sunken: #E7DFD4;
  --surface-alt: #EFE3D5;
  --border-subtle: #D5C7B8;
  --border-control: #8E705B;
  --text-primary: #221C17;
  --text-secondary: #68584A;
  --text-tertiary: #746354;

  // Acentos y estados
  --brand-primary: #A84B00;
  --brand-primary-soft: #FFE7CD;
  --gestion-accion: #EE7901;
  --gestion-en-accion: #221C17;
  --gestion-seleccion: var(--brand-primary-soft);
  --gestion-borde-seleccion: color-mix(in srgb, var(--brand-primary) 55%, var(--border-subtle));
  --gestion-hover: var(--surface-alt);
  --gestion-deshabilitado: var(--text-tertiary);
  --gestion-sombra: 0 6px 16px rgb(34 28 23 / 9%);

  --status-info: #225CA1;
  --status-info-soft: #EAF1FE;
  --status-success: #04724D;
  --status-success-soft: #E5F4EE;
  --status-warning: #9A5B00;
  --status-warning-soft: #FBF1E0;
  --status-danger: #B42318;
  --status-danger-soft: #FDEBE9;
  --brand-secondary: #0F766E;
}

.ion-palette-dark {
  --surface-canvas: #221C17;
  --surface-raised: #31271F;
  --surface-sunken: #2C241D;
  --surface-alt: #493A2D;
  --border-subtle: #59483B;
  --border-control: #AA8D73;
  --text-primary: #F3EFE7;
  --text-secondary: #E7DFD4;
  --text-tertiary: #C6AE98;

  --brand-primary: #FFA14A;
  --brand-primary-soft: rgba(255, 161, 74, 0.14);
  --gestion-sombra: 0 6px 16px rgba(0, 0, 0, 0.40), 0 1px 3px rgba(0, 0, 0, 0.28);

  --status-info: #9BBEFF;
  --status-info-soft: rgb(155 190 255 / 14%);
  --status-success: #34B892;
  --status-success-soft: rgba(52, 184, 146, 0.16);
  --status-warning: #E0A11B;
  --status-warning-soft: rgba(224, 161, 27, 0.16);
  --status-danger: #F87166;
  --status-danger-soft: rgba(248, 113, 102, 0.16);
  --brand-secondary: #2DD4BF;
}
```

---

## 3. Tipografía, Accesibilidad y Layout General

- **Contenedor principal (`main.gestion`):**
  - `padding: 28px clamp(16px, 3vw, 44px) 60px; max-width: 1600px; margin: auto;`
  - Fondo del `<ion-content>`: `var(--surface-canvas)`.
  - Color base de texto en `:host`: `var(--text-primary)`.
- **Jerarquía tipográfica:**
  - `.eyebrow`: `11px`, `font-weight: 700`, `letter-spacing: .09em`, color `var(--text-secondary)`, mayúsculas.
  - `h1`: `28px` (`24px` en móvil `<= 650px`), `font-weight: 700`, color `var(--text-primary)`.
  - `h2`: `19px`, `font-weight: 650`.
  - `h3`: `15px`, `font-weight: 650`.
  - Subtítulos / `<small>` / `.ayuda`: `12px–13px`, color `var(--text-secondary)`.
  - **Cifras tabulares:** `font-variant-numeric: tabular-nums` en contadores KPI, periodos, fechas e importes.
- **Controles interactivos (`button`, `input`, `select`, `textarea`):**
  - `min-height: 44px`, `padding: 10px 13px`, `border: 1px solid var(--border-control)`, `border-radius: 12px`, `background: var(--surface-raised)`, `color: inherit`.
  - `:disabled`: `color: var(--gestion-deshabilitado); background: var(--surface-sunken); cursor: not-allowed; opacity: 1;`
  - `:focus-visible`: `outline: 2px solid var(--brand-primary); outline-offset: 2px;`

---

## 4. Anatomía de Componentes (de arriba hacia abajo)

```html
<ion-content>
  <main class="gestion">
    <!-- 1. Cabecera (.cabecera) -->
    <!-- 2. Estado de sincronización (.sincronizacion) -->
    <!-- 3. Navegación por pestañas (.pestanas) -->
    <!-- 4. Mensajes de feedback (.mensaje.exito / .mensaje.error) -->
    <!-- 5. Tarjetas KPI (.indicadores) -->
    <!-- 6. Panel de Filtros (.filtros + .desplegable-filtros) -->
    <!-- 7. Tabla de Datos (.tabla-scroll > table) -->
    <!-- 8. Vista de Detalle / Revisión (.panel, .datos, .economia, details.documento, modales) -->
  </main>
</ion-content>
```

### 4.1. Cabecera (`.cabecera`) y Sincronización (`.sincronizacion`)
- `.cabecera`: `display: flex; gap: 18px; align-items: center; justify-content: space-between; margin-bottom: 24px;` (en móvil `<= 650px` pasa a `flex-direction: column; align-items: start;`).
- `.sincronizacion`: `font-size: 12px; color: var(--brand-secondary);` (ej. `● Actualización automática conectada`).

### 4.2. Pestañas (`.pestanas`)
- Contenedor: `display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; background: var(--surface-raised); border: 1px solid var(--border-subtle); padding: 5px; border-radius: 20px; box-shadow: var(--gestion-sombra);`
- Botones inactivos: `background: transparent; border-color: transparent; color: var(--text-secondary); padding: 13px;`
- Botón activo (`[aria-current="page"]`): `background: var(--gestion-seleccion); color: var(--brand-primary); box-shadow: 0 1px 5px color-mix(in srgb, var(--text-primary) 9.4%, transparent);`

### 4.3. Tarjetas KPI / Indicadores (`.indicadores`)
- Grid: `display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px;` (`6` columnas en `>= 1600px`, `2` columnas en `<= 650px`).
- Cada tarjeta es un `<button type="button">` con `min-height: 114px`, `padding: 14px`, `border-radius: 20px`, `border: 1px solid var(--border-subtle)`, fondo `color-mix(in srgb, var(--gestion-seleccion) 16%, var(--surface-raised))`.
- Cuando está activa (`[aria-pressed="true"]`): `border-color: var(--indicador-color); background: var(--gestion-seleccion);`.
- Icono circular (`ion-icon`): `32px × 32px`, `padding: 7px`, `border-radius: 50%`, `color: var(--indicador-color)`, `background: var(--indicador-fondo)`.
- Número grande (`strong`): `font-size: clamp(26px, 2.4vw, 34px); font-variant-numeric: tabular-nums;`.
- Variantes semánticas:
  - Por defecto (info): `--status-info` sobre `--status-info-soft`.
  - `.indicador-exito`: `--status-success` sobre `--status-success-soft`.
  - `.indicador-alerta`: `--status-warning` sobre `--status-warning-soft`.
  - `.indicador-mora`: `--status-danger` sobre `--status-danger-soft`.

### 4.4. Panel de Filtros (`.filtros`)
- Caja: `background: var(--surface-raised); border: 1px solid var(--border-subtle); border-radius: 20px; padding: 14px; margin: 16px 0 12px;`
- Fila principal (`.filtros-principales`): `grid-template-columns: minmax(160px, 2fr) repeat(3, minmax(0, 1fr)); gap: 10px 12px;`
  - Buscador (`.buscador input`): borde `var(--status-info)`.
- Acciones (`.mas-filtros`, `.limpiar-filtros`): texto en `var(--status-info)`, `font-size: 13px; font-weight: 650;`, pill `.cantidad-filtros` con fondo `var(--status-info-soft)`.
- Desplegable (`.desplegable-filtros`): animación CSS pura con `grid-template-rows: 0fr` → `.expandido { grid-template-rows: 1fr; }`.

### 4.5. Tabla de Datos (`.tabla-scroll` + `table`)
- Contenedor: `max-height: 66vh; overflow: auto; border: 1px solid var(--border-subtle); border-radius: 20px; background: var(--surface-raised);`
- Cabecera fija (`thead th`): `position: sticky; top: 0; z-index: 1; background: var(--surface-sunken); font-size: 12px; color: var(--text-primary);`
- Celdas (`th, td`): `border-bottom: 1px solid var(--border-subtle);`
- Hover de fila: `tr:hover td { background: var(--gestion-hover); }`
- Fila seleccionada (`.fila-seleccionada td`): `background: var(--status-info-soft);`
- Encabezado de grupo (`.grupo-institucion th`): `background: var(--surface-canvas); color: var(--text-primary);`
- **Pills de estado (`.estado`):** `padding: 3px 8px; border-radius: 999px; font-size: 12px;`
  - Pendiente (default): fondo `var(--status-warning-soft)`, texto `var(--status-warning)`.
  - `.aprobada`: fondo `var(--status-success-soft)`, texto `var(--status-success)`.
  - `.rechazada`: fondo `var(--status-danger-soft)`, texto `var(--status-danger)`.
  - `.resuelta`: fondo `var(--surface-sunken)`, texto `var(--text-secondary)`.
- Texto de mora (`.mora`): `color: var(--status-danger); font-weight: 600;`.

### 4.6. Paneles de Detalle, Acordeones y Botones de Decisión
- **Paneles (`.panel`):** `background: var(--surface-raised); border: 1px solid var(--border-subtle); border-radius: 20px; padding: 22px; box-shadow: var(--gestion-sombra);`
- **Bloque `.economia`:** `background: var(--surface-canvas); border-radius: 16px; padding: 18px;` con `.total dd { color: var(--status-info); font-size: 20px; }`.
- **Acordeones nativos (`<details class="documento">`):** `background: var(--surface-canvas); border: 1px solid var(--border-subtle); border-radius: 16px;`.
- **Botones de decisión tipo pill (`.decision-documento`):** `min-height: 48px; min-width: min(190px, 100%); border-radius: 99px;`
  - `.aceptar-documento`: texto `var(--status-success)`, fondo `var(--status-success-soft)`.
  - `.rechazar-documento`: texto `var(--status-danger)`, fondo `var(--status-danger-soft)`.
  - Icono circular interno (`ion-icon`): `background: var(--surface-raised); border-radius: 50%; padding: 4px;`.
- **Modales (`.decision-modal`, `.visor-modal`):** `--background: var(--surface-raised); --color: var(--text-primary); --border-radius: 20px;`.
