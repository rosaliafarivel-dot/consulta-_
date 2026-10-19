import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { SHOTS } from './shots.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DESTINO = join(RAIZ, 'public', 'capturas');

const APP = process.env.INTEGRA_APP ?? 'http://localhost:4211';
const API = process.env.INTEGRA_API ?? 'http://localhost:3011/api';
const USUARIO = process.env.INTEGRA_USER ?? 'admin';
const CONTRASENA = process.env.INTEGRA_PASS ?? 'Admin@2026';

const ANCHO = 1920;
const ALTO = 1080;

// La sesión se inyecta en localStorage en vez de recorrer el formulario de
// login, porque el selector de establecimiento usa un action-sheet de Ionic.
async function construirSesion() {
  const login = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario: USUARIO, contrasena: CONTRASENA }),
  });
  if (!login.ok) throw new Error(`Login falló (${login.status}). ¿Está arriba el backend en ${API}?`);
  const { data } = await login.json();

  const respuesta = await fetch(`${API}/establecimientos`, {
    headers: { Authorization: `Bearer ${data.token}` },
  });
  const establecimientos = respuesta.ok ? (await respuesta.json()).data : [];
  const establecimiento =
    establecimientos.find(e => e.stb_id === data.usuario.srs_establecimiento_id) ?? establecimientos[0];

  return {
    usuario: data.usuario,
    rol: data.rol,
    token: data.token,
    establecimientoSeleccionado: establecimiento,
  };
}

async function main() {
  const soloEstos = process.argv.slice(2);
  const pendientes = soloEstos.length
    ? SHOTS.filter(s => soloEstos.some(f => s.name.includes(f)))
    : SHOTS;

  if (!pendientes.length) {
    console.error('Ninguna captura coincide con el filtro:', soloEstos.join(', '));
    process.exit(1);
  }

  await mkdir(DESTINO, { recursive: true });
  const sesion = await construirSesion();
  console.log(`Sesión lista para ${sesion.usuario.srs_usuario} (${sesion.rol.rls_nombre})`);

  const navegador = await chromium.launch();
  const contexto = await navegador.newContext({
    viewport: { width: ANCHO, height: ALTO },
    deviceScaleFactor: 2,
    locale: 'es-BO',
    timezoneId: 'America/La_Paz',
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });

  await contexto.addInitScript(
    ([sesionSerializada, temaSerializado]) => {
      localStorage.setItem('integra_sesion', sesionSerializada);
      localStorage.setItem('integra_tema', temaSerializado);
    },
    [JSON.stringify(sesion), JSON.stringify('claro')],
  );

  const pagina = await contexto.newPage();
  const errores = [];
  const informe = [];

  for (const shot of pendientes) {
    try {
      await pagina.goto(`${APP}${shot.route}`, { waitUntil: 'networkidle', timeout: 45000 });
      await pagina.waitForTimeout(1200);

      if (shot.preparar) await shot.preparar(pagina);

      await pagina.addStyleTag({
        content: `
          *::-webkit-scrollbar { display: none !important; }
          *, *::before, *::after {
            animation-duration: 0s !important;
            animation-delay: 0s !important;
            transition-duration: 0s !important;
            transition-delay: 0s !important;
          }
        `,
      });
      await pagina.waitForTimeout(300);

      const urlFinal = new URL(pagina.url()).pathname;
      if (urlFinal.startsWith('/login')) {
        throw new Error('la app redirigió a /login (sesión inválida)');
      }

      // Señal de página vacía: la ruta existe pero no hay datos que mostrar.
      const texto = (await pagina.locator('body').innerText()).trim();
      const vacia = /no hay|sin registros|sin resultados|en construcci/i.test(texto);

      await pagina.screenshot({ path: join(DESTINO, `${shot.name}.png`) });
      informe.push({ name: shot.name, route: shot.route, urlFinal, vacia, caracteres: texto.length });
      console.log(`${vacia ? '⚠ ' : '✓ '}${shot.name}${vacia ? '  (parece vacía)' : ''}`);
    } catch (error) {
      errores.push({ shot: shot.name, route: shot.route, error: error.message });
      console.log(`✗ ${shot.name} — ${error.message}`);
    }
  }

  await navegador.close();
  await writeFile(join(DESTINO, '_informe.json'), JSON.stringify({ informe, errores }, null, 2));

  console.log(`\n${informe.length} capturas en ${DESTINO}`);
  if (errores.length) console.log(`${errores.length} fallaron — ver _informe.json`);
  const vacias = informe.filter(i => i.vacia);
  if (vacias.length) console.log(`${vacias.length} parecen vacías: ${vacias.map(v => v.name).join(', ')}`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
