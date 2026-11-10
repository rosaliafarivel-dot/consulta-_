# Rediseño del Portal del Empleador

La ruta real del proyecto es `/portal-empleador`. Se conserva esa ruta y el módulo Angular/Ionic existente.

## Alcance

- Acceso patronal y cambio obligatorio de contraseña.
- Cabecera institucional y navegación lateral con modos compacto y móvil.
- Selección de período, nómina editable y nivelación SMN.
- Liquidación de aportes y mora, parámetros editables y resumen.
- Revisión del FORM. COT. 01, emisión de CUT y presentación del resultado.
- Historial de declaraciones y acciones de impresión existentes.

La estructura clara toma como referencia INTEGRA; los indicadores, acentos turquesa y el resumen de liquidación incorporan la referencia Mercurio. No se agregaron dependencias, endpoints, estados de negocio ni datos de demostración. Los indicadores utilizan las propiedades existentes del componente.

Las explicaciones de preparación de nómina, normativa SMN, información del formulario, accesos de demostración y vista secundaria de firmas utilizan desplegables HTML nativos. Las advertencias de mora, parámetros editables, declaración jurada y condiciones de confirmación permanecen visibles.

## Archivos

Dentro de `integra/src/app/features/cotizaciones/portal-empleador/`:

| Archivo | Responsabilidad |
| --- | --- |
| `portal-empleador.page.html` | Estructura visual, navegación, ayudas y accesibilidad |
| `portal-empleador.page.scss` | Identidad, acceso, cabecera y navegación |
| `portal-empleador.forms.scss` | Nómina, indicadores, tablas y liquidación |
| `portal-empleador.documents.scss` | Formulario oficial en pantalla y estilos originales de impresión |
| `portal-empleador.responsive.scss` | Adaptaciones de pantalla, móvil y movimiento reducido |
| `portal-empleador.page.ts` | Importación de estilos y dos estados exclusivos de presentación del menú |
| `portal-empleador.page.spec.ts` | Ocho pruebas de continuidad funcional del portal |

Todos los estilos permanecen encapsulados en el componente. No se modificaron componentes compartidos, servicios, rutas, contratos, autenticación ni cálculos.

## Verificación

- Compilación de producción con `npm run build -- --progress=false`.
- Suite completa: **73 pruebas aprobadas**, incluidas las ocho del portal, mediante Karma/Jasmine y Edge en modo headless con el lanzador Chromium existente.
- Comparación contra el código original: se conservan los 36 enlaces `ngModel`, cinco eventos `change`, diez eventos `ngModelChange`, seis condiciones `disabled` y 22 acciones que invocan métodos existentes.
- La plantilla de impresión y el bloque original de estilos de impresión se conservaron íntegros.
- El TypeScript de negocio es idéntico al original al excluir las importaciones de estilos y los dos estados visuales.
- `git diff --check` sin errores.

La compilación conserva avisos de Sass/CommonJS y advertencias de tamaño de estilos; ningún archivo supera el límite de error de 30 kB. No se modificaron los presupuestos de compilación.

### Límites de verificación

La integración de navegador interactivo no estuvo disponible. Las pruebas renderizan el componente y ejercitan sus controles, pero no sustituyen una inspección visual en escritorio, tablet y móvil. Después del rediseño se configuró PostgreSQL local y se verificaron el acceso administrativo, las consultas del portal y la descarga Excel contra el backend; los detalles están en [Ejecución local](ejecucion-local.md). No se verificaron importación Excel ni salida física de impresión. No se enviaron declaraciones ni se modificaron contraseñas de usuarios.

## Vista local

Para iniciar frontend, backend y PostgreSQL, ejecutar `iniciar-local.cmd` desde la raíz y abrir `http://localhost:4211/portal-empleador`. Para iniciar únicamente el frontend, ejecutar `npm start` desde `integra/`.

Las dependencias instaladas corresponden al `package-lock.json` existente. Los archivos locales ignorados `environment.ts` y `environment.prod.ts` se inicializaron desde `environment.example.ts`; mantienen `/api` como URL relativa. El proxy de desarrollo existente apunta a `http://localhost:3011`.
