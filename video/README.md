# Video promocional de INTEGRA

Video de 180 s (30 fps · 5400 frames · 1920×1080) construido con [Remotion](https://remotion.dev).
Las pantallas del producto son capturas reales de la app, tomadas con Playwright.

## Requisitos

La captura necesita la app y el backend arriba (en este servidor corren con PM2):

```bash
pm2 start ai-integra-front ai-integra-back   # front :4211, back :3011
```

## Uso

```bash
npm install
npx playwright install chromium   # solo la primera vez

npm run capture                   # 58 capturas → public/capturas/
npm run capture -- farmacia       # solo las que coincidan con el filtro

npm run studio                    # editor visual de Remotion
npm run render                    # → out/integra-promo.mp4
```

## Estructura

| Ruta | Qué hay |
|---|---|
| `src/timeline.ts` | **Todos los tiempos en frames.** Ajustar aquí, no en las escenas. |
| `src/theme.ts` | Paleta, tipografía, duración y el beat (15 frames a 120 BPM). |
| `src/scenes/` | Las 8 escenas del guion. |
| `src/components/` | `Frase` (resaltado `**negrita**` + subrayado animado), `Marca`, `Mockup`, `TarjetaCapitulo`, `BloquePantalla`, `WhipPan`. |
| `capture/shots.mjs` | Lista de capturas: nombre de archivo, ruta y preparación opcional. |
| `capture/capture.mjs` | Script de Playwright. |

## Notas de captura

- La sesión se inyecta en `localStorage` (`integra_sesion`) a partir de un login real
  contra `/api/auth/login`, en vez de recorrer el formulario: el selector de
  establecimiento usa un action-sheet de Ionic, incómodo de automatizar.
- Se fuerza el tema claro (`integra_tema`) para que todas las capturas sean consistentes.
- Laboratorio e imagenología **no** son rutas de primer nivel: cuelgan de
  `/examenes-diagnostico/…`.
- Una pantalla que abre en la fecha de hoy puede salir vacía. Para esos casos,
  `shots.mjs` acepta un `preparar(pagina)` que interactúa antes de capturar
  (ver `reserva-fichas-agenda`, que se posiciona en una fecha con reservas).
- El script marca con `⚠` las capturas que parecen vacías y deja un `_informe.json`.

## Pendiente

El video se renderiza **sin audio**. El guion pide una pista a 120 BPM con secciones
diferenciadas (intro, build, drops por capítulo, outro). Para añadirla: dejar el
archivo en `public/`, e incluir `<Audio src={staticFile('musica.mp3')} />` en
`src/Promo.tsx`.
