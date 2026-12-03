const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const crearQr = require('qrcode-generator');

const ALTO_PIE = 96;
const LADO_QR = 78;
const negro = rgb(0, 0, 0);
const blanco = rgb(1, 1, 1);

function dibujarQr(pagina, matriz, x, y) {
  const n = matriz.getModuleCount();
  const modulo = LADO_QR / (n + 8);
  pagina.drawRectangle({ x, y, width: LADO_QR, height: LADO_QR, color: blanco });
  for (let fila = 0; fila < n; fila++) {
    for (let columna = 0; columna < n;) {
      if (!matriz.isDark(fila, columna)) { columna++; continue; }
      const inicio = columna++;
      while (columna < n && matriz.isDark(fila, columna)) columna++;
      pagina.drawRectangle({
        x: x + (inicio + 4) * modulo,
        y: y + (n - fila + 3) * modulo,
        width: (columna - inicio) * modulo,
        height: modulo,
        color: negro,
      });
    }
  }
}

async function identificarPdf(entrada, identidad) {
  const pdf = await PDFDocument.load(entrada, { updateMetadata: false, throwOnInvalidObject: true });
  const fuente = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const qr = crearQr(0, 'M');
  qr.addData(identidad.url);
  qr.make();
  const fecha = new Intl.DateTimeFormat('es-BO', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/La_Paz',
  }).format(identidad.fecha);
  const paginas = pdf.getPages();
  if (!paginas.length) throw new Error('El documento generado no contiene páginas.');

  for (const [i, pagina] of paginas.entries()) {
    const { width, height } = pagina.getSize();
    if (width < 290 || height < 210 || pagina.getRotation().angle % 360 !== 0) {
      throw new Error('El formato documental requiere una plantilla de impresión compatible.');
    }
    // Reserva espacio dentro del papel original. Mantiene proporciones y orientación.
    const escala = (height - ALTO_PIE) / height;
    pagina.scaleContent(escala, escala);
    pagina.translateContent((width - width * escala) / 2, ALTO_PIE);
    pagina.resetPosition();
    pagina.drawRectangle({ x: 0, y: 0, width, height: ALTO_PIE, color: blanco });
    pagina.drawLine({ start: { x: 20, y: 89 }, end: { x: width - 20, y: 89 }, thickness: 0.5, color: negro });
    dibujarQr(pagina, qr, width - LADO_QR - 18, 5);
    const pintar = (texto, y, font = fuente, size = 8) => {
      pagina.drawText(texto, { x: 20, y, font, size, color: negro });
    };
    pintar('CSCyRA · Verificación documental INTEGRA', 73, negrita, 9);
    pintar('Documento ' + identidad.codigo, 59, negrita);
    pintar('Expediente ' + identidad.expediente + '  |  Versión ' + identidad.version, 46);
    pintar('Emitido el ' + fecha + '  |  Página ' + (i + 1) + ' de ' + paginas.length, 33);
    pintar('UUID ' + identidad.uuid, 22);
    pintar('Escanee el QR para consultar el registro y su estado.', 11);
  }
  return Buffer.from(await pdf.save());
}

async function marcarBorrador(entrada) {
  const pdf = await PDFDocument.load(entrada, { updateMetadata: false });
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  const aviso = 'BORRADOR - VISTA PREVIA';
  for (const pagina of pdf.getPages()) {
    const { width, height } = pagina.getSize();
    const size = 22;
    pagina.drawText(aviso, {
      x: (width - font.widthOfTextAtSize(aviso, size)) / 2, y: height / 2,
      size, font, color: rgb(0.65, 0.08, 0.08), opacity: 0.35,
    });
  }
  return Buffer.from(await pdf.save());
}

module.exports = { identificarPdf, marcarBorrador };
