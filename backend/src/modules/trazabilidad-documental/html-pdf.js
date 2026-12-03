const fs = require('node:fs');
const path = require('node:path');
const ApiError = require('../../utils/api-error');

async function htmlPdf(html) {
  const ejecutable = process.env.DOCUMENTOS_CHROMIUM || (process.platform === 'win32'
    ? path.join(process.env['ProgramFiles(x86)'] || 'C:/Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe')
    : '/usr/bin/chromium');
  if (!fs.existsSync(ejecutable)) {
    throw new ApiError(503, 'impresion_no_configurada', 'Configure un Chromium local para la emisión de plantillas HTML.');
  }
  const puppeteer = require('puppeteer-core');
  const entorno = Object.fromEntries(Object.entries(process.env).filter(([clave]) =>
    /^(PATH|SYSTEMROOT|WINDIR|TEMP|TMP|USERPROFILE|HOME|LANG|APPDATA|LOCALAPPDATA)$/i.test(clave)));
  const browser = await puppeteer.launch({ executablePath: ejecutable, headless: true, env: entorno,
    timeout: 15000, args: ['--disable-gpu', '--disable-background-networking'] });
  try {
    const pagina = await browser.newPage();
    await pagina.setJavaScriptEnabled(false);
    await pagina.setRequestInterception(true);
    pagina.on('request', solicitud => {
      const permitir = solicitud.url().startsWith('data:') || solicitud.url() === 'about:blank';
      return permitir ? solicitud.continue() : solicitud.abort();
    });
    await pagina.setContent(html, { waitUntil: 'load', timeout: 10000 });
    return Buffer.from(await pagina.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true, timeout: 10000 }));
  } finally {
    await browser.close();
  }
}

module.exports = { htmlPdf };
