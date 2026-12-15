const { readdirSync, readFileSync } = require('node:fs');
const { resolve, relative } = require('node:path');

const raiz = resolve(__dirname, '../../../..');
const backend = 'backend/src/modules/';
const frontend = 'frontend/src/app/features/cotizaciones/';
const motor = backend + 'trazabilidad-documental/';
const gestion = backend + 'gestion-planillas/';
const cot = backend + 'cotizaciones/';
const fuentes = new Map();

function agregar(carpeta) {
  for (const entrada of readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = resolve(carpeta, entrada.name);
    if (entrada.isDirectory()) agregar(ruta);
    else if (/\.(ts|js|html)$/.test(ruta) && !/\.(spec|test)\.[jt]s$/.test(ruta)) {
      fuentes.set(relative(raiz, ruta).replaceAll('\\', '/'), readFileSync(ruta, 'utf8'));
    }
  }
}

beforeAll(() => [frontend, cot, gestion, motor].forEach(ruta => agregar(resolve(raiz, ruta))));

test('toda generación de PDF en Cotizaciones, Mora y Portal está inventariada', () => {
  const creacion = /(?:\bnew\s+jsPDF\s*\(|\bPDFDocument\.(?:create|load)\s*\(|\.pdf\s*\(\s*\{\s*format\s*:)/g;
  const esperados = {
    [frontend + 'portal-empleador/services/portal-documentos-plantilla.ts']: 3,
    [gestion + 'af06.js']: 1,
    [gestion + 'recibos.js']: 1,
    [gestion + 'recibos-institucionales.js']: 1,
    [gestion + 'kardex-pdf.js']: 1,
    [gestion + 'matriz-general-pdf.js']: 1,
    [gestion + 'estado-ingresos-pdf.js']: 1,
    [gestion + 'gestion.service.js']: 2, // Validación de PDF o imágenes de respaldo recibidas.
    [motor + 'documentos-pdf.js']: 2,
    [motor + 'html-pdf.js']: 1,
    [motor + 'portal.js']: 2,
  };
  const encontrados = Object.fromEntries(Array.from(fuentes, ([ruta, texto]) =>
    [ruta, Array.from(texto.matchAll(creacion)).length]).filter(([, cantidad]) => cantidad));
  expect(encontrados).toEqual(esperados);
});

test('las salidas HTTP directas sólo corresponden a vistas previas, históricos o adjuntos recibidos', () => {
  const httpPdf = /(?:\.type\s*\(\s*['"]application\/pdf|(?:setHeader|set)\s*\(\s*['"]Content-Type['"][^\n]*application\/pdf)/gi;
  const rutas = Object.fromEntries(Array.from(fuentes, ([ruta, texto]) =>
    [ruta, Array.from(texto.matchAll(httpPdf)).length]).filter(([, cantidad]) => cantidad));
  expect(rutas).toEqual({
    [cot + 'cotizaciones.controller.js']: 3, // Anexos cargados por usuarios.
    [cot + 'cotizaciones.routes.js']: 1, // Respaldo de congelamiento cargado por usuario.
    [gestion + 'recibos.js']: 1, // Recibo histórico original.
    [gestion + 'estado-ingresos.routes.js']: 1, // PDF con marca BORRADOR.
    [motor + 'documentos.service.js']: 1,
  });
  expect(fuentes.get(gestion + 'recibos.js')).toContain("res.set('X-Documento-Historico', '1')");
  expect(fuentes.get(gestion + 'estado-ingresos.routes.js')).toContain('marcarBorrador(original)');
});

test('los puntos de entrega y emisión oficiales llaman al registro central', () => {
  for (const ruta of ['kardex.routes.js', 'matriz-general.routes.js', 'estado-ingresos.routes.js']) {
    expect(fuentes.get(gestion + ruta)).toMatch(/documentos\.enviar\(res, await emitirReporte/);
  }
  expect(fuentes.get(gestion + 'recibos.js')).toMatch(/trazabilidad\.emitir\(/);
  expect(fuentes.get(gestion + 'recibos.js')).toMatch(/trazabilidad\.enviar\(res, recibo\.documento\)/);
  expect(fuentes.get(gestion + 'recibos-institucionales.js')).toMatch(/registro\.emitir\(\{/);
  expect(fuentes.get(gestion + 'gestion.routes.js')).toMatch(/\.enviar\(res, documento\)/);
  expect(fuentes.get(gestion + 'gestion.routes.js')).toMatch(/\.enviar\(res, pdf\)/);
  expect(fuentes.get(cot + 'cotizaciones.routes.js')).toMatch(/\.enviar\(res, doc\)/);
  expect(fuentes.get(cot + 'cotizaciones.routes.js')).toMatch(/registroDocumental\(\)\.enviar\(res, await .*emitirDetalle/);
  for (const ruta of ['portal.js', 'convenios.js', 'mora.js', 'reportes.js']) {
    expect(fuentes.get(motor + ruta)).toMatch(/(?:registro|documentos)\.emitir\(\{/);
  }
});

test('las excepciones del control de salida quedan limitadas a las rutas auditadas', () => {
  const permitidos = {
    [motor + 'documentos.service.js']: 1,
    [gestion + 'estado-ingresos.routes.js']: 1,
    [gestion + 'recibos.js']: 1,
    [gestion + 'gestion.routes.js']: 2,
    [cot + 'cotizaciones.controller.js']: 3,
    [cot + 'cotizaciones.routes.js']: 1,
  };
  const encontrados = Object.fromEntries(Array.from(fuentes, ([ruta, contenido]) =>
    [ruta, Array.from(contenido.matchAll(/\.autorizarPdf\(/g)).length]).filter(([, cantidad]) => cantidad));
  expect(encontrados).toEqual(permitidos);
  expect(readFileSync(resolve(raiz, 'backend/src/app.js'), 'utf8')).toContain('control-emision');
});

test('en el cliente no se guarda con jsPDF ni se imprime HTML oficial', () => {
  for (const [ruta, texto] of fuentes) {
    if (!ruta.startsWith(frontend)) continue;
    expect(texto).not.toMatch(/\bdoc\.save\(|\b(?:jsPDF|PDFDocument).*\btoFile\(/);
    if (ruta === frontend + 'convenios/convenios.page.ts') {
      expect((texto.match(/window\.print\(/g) || []).length).toBeLessThanOrEqual(2);
      expect(texto).toMatch(/tablaAmortizacionHtml\([^\n]*true\)/);
      expect(fuentes.get(frontend + 'convenios/convenios-plantillas.ts')).toMatch(/BORRADOR/);
    } else expect(texto).not.toMatch(/window\.print\(/);
  }
  const portal = frontend + 'portal-empleador/portal-empleador.page.';
  expect(fuentes.get(frontend + 'convenios/convenios.page.ts')).toContain('marcarPrevisualizacion(doc)');
  expect(fuentes.get(frontend + 'portal-empleador/services/portal-documentos-plantilla.ts')).toContain('BORRADOR');
  if (fuentes.has(portal + 'ts') || fuentes.has(portal + 'html')) {
    expect(fuentes.get(portal + 'ts')).toContain('marcarPrevisualizacion(doc)');
    expect(fuentes.get(portal + 'html')).toContain('marca-impresion-borrador');
  }
});
