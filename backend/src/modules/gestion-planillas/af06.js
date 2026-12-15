const fs = require('fs/promises');
const path = require('path');
const ExcelJS = require('exceljs');
const JSZip = require('jszip');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { enLetras } = require('./af06-datos');

const WIDTH = 165 / 25.4 * 72, HEIGHT = 215 / 25.4 * 72;
const base = path.join(__dirname, 'plantillas');
const numeros = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moneda = v => {
  if (v == null) return 'No registrado';
  const [entero, centavos = '00'] = String(v).split('.');
  return numeros.formatToParts(Number(entero)).map(p => p.type === 'fraction' ? centavos.padEnd(2, '0') : p.value).join('');
};
const fecha = v => new Intl.DateTimeFormat('es-BO', { timeZone: 'America/La_Paz' }).format(new Date(v));
const limpio = v => String(v ?? '').replace(/[^\x20-\x7e\xa0-\xff]/g, ' ');

async function preparar(datos, sello) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(path.join(base, 'recibo-af06.xlsx'));
  const s = workbook.worksheets[0], a = datos.af06;
  const periodos = datos.periodos || [];
  const conjunta = periodos.length > 1;
  // Excel comparte estilos entre celdas; aislarlos antes de completar el formulario.
  for (let r = 1; r <= 44; r++) for (let c = 1; c <= 28; c++) {
    const cell = s.getCell(r, c); cell.style = JSON.parse(JSON.stringify(cell.style));
  }
  const escribir = (direccion, valor, size = 9, fuerte = false) => {
    const c = s.getCell(direccion); c.value = valor;
    c.numFmt = 'General';
    c.font = { name: 'Arial', size, bold: fuerte, color: { argb: 'FF000000' } };
    c.alignment = { vertical: 'middle', wrapText: true };
  };
  const unir = (rango, valor, size = 9, fuerte = false) => {
    s.mergeCells(rango); escribir(rango.split(':')[0], valor, size, fuerte);
  };
  const numerico = (rango, valor) => {
    unir(rango, valor == null ? 'N/D' : Number(valor) >= 1e13 ? moneda(valor) : Number(valor));
    const c = s.getCell(rango.split(':')[0]); c.numFmt = '#,##0.00'; c.alignment.horizontal = 'right';
  };
  s.getCell('A1').value = null;
  escribir('Z1', ''); unir('X1:AB1', 'Form. AF-06', 8);
  s.addImage(0, 'A1:F6');
  for (const rango of ['U4:Z5', 'AA4:AB5', 'T6:Z7', 'AA6:AB7', 'K33:N33', 'K35:N35', 'V33:X33']) s.unMergeCells(rango);
  escribir('AA2', null); s.getCell('AA2').style = {}; s.getCell('AB2').style = {};
  unir('H4:T5', `Cod: ${datos.numero}`, 8);
  unir('U4:AB5', `Fecha: ${fecha(datos.fecha)}`, 9);
  unir('T6:AB7', `Administración Regional: ${a.regional || 'No registrada'}`, 9);
  escribir('H2', 'RECIBO DE PAGOS DE APORTES', 12, true);
  escribir('B7', `Cotizante: ${datos.razonSocial}`, 10, true);
  for (const fila of [8, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]) {
    const c = s.getCell(`B${fila}`); c.font = { name: 'Arial', size: fila === 8 ? 10 : 9, bold: fila === 8 }; c.alignment = { wrapText: true, vertical: 'middle' };
  }
  s.unMergeCells('B15:G15'); unir('B15:K15', conjunta ? 'Períodos cancelados:' : 'Correspondiente al mes de:', 9);
  escribir('B18', 'Actualización UFV:');
  numerico('L13:S13', a.salario);
  numerico('AA14:AB14', a.aporte);
  if (a.conceptoAportes) unir('H14:Z14', a.conceptoAportes, 9);
  unir('L15:S15', conjunta ? `${periodos.length} · Ver anexo` : datos.periodo);
  unir('H16:S16', datos.patronal || 'No registrado');
  unir('H17:K17', a.diasMora ?? 'N/D');
  numerico('T18:Z18', a.actualizacion);
  numerico('T19:Z19', a.intereses);
  unir('H20:I20', '10'); unir('H21:I21', '1');
  unir('J20:S20', '% S/INT.', 9); unir('J21:S21', '% S/LA NO/P/LLAS.', 9);
  numerico('T20:Z20', a.multaIntereses);
  numerico('T21:Z21', a.multaPlanillas);
  unir('H22:K22', a.trabajadores ?? 'N/D');
  const observaciones = [
    `${conjunta ? 'Periodos e identificaciones COT-01 en el anexo' : 'CUT: ' + (datos.codigo || datos.declaracionId)} | NIT: ${datos.nit || 'No registrado'}`,
    a.general == null ? 'Aporte general y nivelación SMN: desglose no disponible en el origen.' : `Aporte general: Bs ${moneda(a.general)} | Nivelación SMN: Bs ${moneda(a.nivelacion)}`,
    `Complementarios: Bs ${moneda(a.complementarios)} | Recargos: Bs ${moneda(a.recargos)}${a.desgloseMora ? '' : ' (sin desglose de origen)'}`,
    `TOTAL LIQUIDADO: Bs ${moneda(datos.totalDeclarado)} | PAGO RECIBIDO: Bs ${moneda(datos.pagado)}`,
    `SALDO PENDIENTE: Bs ${moneda(datos.saldo)}${datos.numeroComplementaria ? ' | Boleta: ' + datos.numeroComplementaria : ' | Pago total'}`,
  ];
  observaciones.forEach((v, i) => unir(`B${24 + i}:AB${24 + i}`, v, i === 4 ? 8 : 9, i >= 3));
  unir('F29:AB31', enLetras(datos.pagado), 10, true);
  const pagos = datos.pago.pagos || [];
  if (pagos.length > 1) {
    unir('K33:AB34', `${pagos.length} depósitos verificados. Consulte el anexo de comprobantes.`, 9);
    unir('K35:AB36', `Último depósito: ${datos.pago.fechaPago} | Monto consolidado: Bs ${moneda(datos.pagado)}`, 9);
    const anexo = workbook.addWorksheet('Comprobantes');
    anexo.addRow(['Recibo', datos.numero]);
    anexo.addRow(['Número de depósito', 'Banco', 'Fecha de depósito', 'Presentación presencial', 'Monto (Bs)']).font = { bold: true };
    for (const pago of pagos) anexo.addRow([pago.comprobante, pago.banco, pago.fechaPago, pago.fechaPresencial, Number(pago.monto)]);
    anexo.getColumn(1).width = 39; anexo.getColumn(1).alignment = { wrapText: true };
    anexo.getColumn(2).width = 25;
    anexo.getColumn(3).width = 18;
    anexo.getColumn(4).width = 23;
    anexo.getColumn(5).width = 18; anexo.getColumn(5).numFmt = '#,##0.00';
  } else {
    unir('K33:AB34', `Depósito Nro: ${datos.pago.comprobante} | Banco: ${datos.pago.banco}`, 9);
    unir('K35:AB36', `Fecha depósito: ${datos.pago.fechaPago} | Presentación presencial: ${datos.pago.fechaPresencial || 'No registrada'} | Monto: Bs ${moneda(datos.pagado)}`, 9);
  }
  unir('D39:N39', datos.funcionario, 8);
  unir('B42:AB42', 'Sello de integridad INTEGRA (HMAC-SHA256):', 7);
  unir('B43:AB43', sello, 7);
  unir('B44:AB44', 'Respaldo del pago verificado. Las firmas manuscritas se completan en los espacios previstos.', 7);
  for (let r = 1; r <= 44; r++) s.getRow(r).height = r === 7 ? 25 : r >= 24 && r <= 28 ? 19 : 12;
  if (conjunta) {
    const anexo = workbook.addWorksheet('Periodos');
    anexo.columns = [{ width: 24 }, { width: 64 }, { width: 23 }];
    anexo.addRow(['Recibo', datos.numero]);
    anexo.addRow(['Periodo', 'COT-01', 'Importe acreditado (Bs)']).font = { bold: true };
    for (const p of periodos) anexo.addRow([p.periodo, p.codigo || 'No disponible', moneda(p.importe)]);
    anexo.addRow(['Total acreditado', '', moneda(datos.pagado)]).font = { bold: true };
    anexo.getColumn(2).alignment = { wrapText: true };
    anexo.pageSetup = { orientation: 'portrait', fitToWidth: 1, fitToHeight: 0, fitToPage: true };
  }
  for (let r = 8; r <= 41; r++) {
    for (const [col, lado] of [['B', 'left'], ['AB', 'right']]) {
      const c = s.getCell(`${col}${r}`).master;
      c.border = { ...c.border, [lado]: { style: 'thin' } };
    }
  }
  s.getRow(39).height = 20;
  s.getColumn(27).width = s.getColumn(28).width = 9;
  s.views = [{ ...(s.views[0] || {}), showGridLines: false }];
  s.pageSetup = { ...s.pageSetup, printArea: 'A1:AB44', orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, paperSize: 0, paperWidth: '165mm', paperHeight: '215mm', margins: { left: 0.15, right: 0.15, top: 0.15, bottom: 0.15, header: 0, footer: 0 } };
  // No heredar el DEVMODE Letter de la impresora del archivo de referencia.
  delete s.pageSetup.printerSettings;
  workbook.creator = 'INTEGRA CSCyRA'; workbook.created = new Date(datos.fecha);
  workbook.modified = new Date(datos.fecha);
  return workbook;
}

async function excel(datos, sello) {
  const zip = await JSZip.loadAsync(await (await preparar(datos, sello)).xlsx.writeBuffer());
  // ExcelJS no serializa los tamaños de papel personalizados de OOXML.
  const hoja = zip.file('xl/worksheets/sheet1.xml');
  const xml = await hoja.async('string');
  zip.file(hoja.name, xml.replace(/<pageSetup\b([^>]*?)\/?>(?:<\/pageSetup>)?/, (_, atributos) =>
    `<pageSetup${atributos.replace(/\s(?:paperSize|paperWidth|paperHeight)="[^"]*"/g, '')} paperWidth="165mm" paperHeight="215mm"/>`));
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

// La misma grilla, combinaciones y datos alimentan ambos formatos.
async function documento(datos, sello) {
  const workbook = await preparar(datos, sello), s = workbook.worksheets[0];
  const pdf = await PDFDocument.create(), page = pdf.addPage([WIDTH, HEIGHT]);
  const font = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const xs = [0], ys = [0];
  for (let c = 1; c <= 28; c++) xs.push(xs[c - 1] + ((s.getColumn(c).width || 8.43) * 7 + 5) * 0.75);
  for (let r = 1; r <= 44; r++) ys.push(ys[r - 1] + s.getRow(r).height);
  const sx = (WIDTH - 24) / xs[28], sy = (HEIGHT - 24) / ys[44];
  const rangos = s.model.merges.map(rango => { const [desde, hasta] = rango.split(':').map(v => s.getCell(v)); return { r: desde.row, c: desde.col, finR: hasta.row, finC: hasta.col }; });
  for (let r = 1; r <= 44; r++) for (let c = 1; c <= 28; c++) {
    const cell = s.getCell(r, c);
    if (cell.isMerged && cell.master.address !== cell.address) continue;
    const area = rangos.find(m => m.r === r && m.c === c) || { finR: r, finC: c };
    const x = 12 + xs[c - 1] * sx, top = HEIGHT - 12 - ys[r - 1] * sy;
    const width = (xs[area.finC] - xs[c - 1]) * sx, height = (ys[area.finR] - ys[r - 1]) * sy;
    const border = cell.border || {};
    for (const lado of ['left', 'right', 'top', 'bottom']) if (border[lado]?.style) {
      const vertical = lado === 'left' || lado === 'right';
      const start = { x: x + (lado === 'right' ? width : 0), y: top - (lado === 'bottom' ? height : 0) };
      page.drawLine({ start, end: { x: start.x + (vertical ? 0 : width), y: start.y - (vertical ? height : 0) }, thickness: 0.45, color: rgb(0, 0, 0) });
    }
    if (cell.value == null) continue;
    const text = limpio(typeof cell.value === 'number' && cell.numFmt === '#,##0.00' ? moneda(cell.value) : cell.text);
    const f = cell.font?.bold ? bold : font;
    let size = Math.min(10, (cell.font?.size || 9) * 0.82), lines;
    const wrap = () => {
      const result = []; let line = '';
      for (const char of text) {
        if (line && f.widthOfTextAtSize(line + char, size) > width - 4) { result.push(line); line = ''; }
        line += char;
      }
      if (line) result.push(line); return result;
    };
    do { lines = wrap(); if (lines.length * (size + 1) <= height - 2) break; size -= 0.25; } while (size > 5);
    if (lines.length * (size + 1) > height - 1) throw new Error(`El contenido de ${cell.address} excede el espacio del recibo AF-06.`);
    let y = top - (height - lines.length * (size + 1)) / 2 - size;
    for (const line of lines) {
      const dx = cell.alignment?.horizontal === 'right' ? width - f.widthOfTextAtSize(line, size) - 2 : 2;
      page.drawText(line, { x: x + dx, y, font: f, size, color: rgb(0, 0, 0) }); y -= size + 1;
    }
  }
  const logo = await pdf.embedPng(await fs.readFile(path.join(base, 'logo-af06.png')));
  const boxWidth = xs[6] * sx, boxHeight = ys[6] * sy;
  const scaled = logo.scale(Math.min((boxWidth - 4) / logo.width, (boxHeight - 4) / logo.height));
  page.drawImage(logo, { x: 12 + (boxWidth - scaled.width) / 2, y: HEIGHT - 12 - boxHeight + (boxHeight - scaled.height) / 2, width: scaled.width, height: scaled.height });
  if (datos.periodos?.length > 1) {
    let hoja, y;
    const nuevaHoja = () => {
      hoja = pdf.addPage([WIDTH, HEIGHT]);
      hoja.drawText('PERÍODOS CANCELADOS', { x: 25, y: HEIGHT - 32, size: 11, font: bold });
      hoja.drawText(limpio(datos.numero), { x: 25, y: HEIGHT - 47, size: 9, font });
      y = HEIGHT - 72;
    };
    const mes = new Intl.DateTimeFormat('es-BO', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    nuevaHoja();
    for (const p of datos.periodos) {
      const titulo = `${mes.format(new Date(p.periodo + '-01T12:00:00Z'))} | Bs ${moneda(p.importe)}`;
      const lineas = [titulo];
      let linea = '';
      for (const letra of limpio(p.codigo || 'COT-01 no disponible')) {
        if (font.widthOfTextAtSize(linea + letra, 9) > WIDTH - 50) { lineas.push(linea); linea = ''; }
        linea += letra;
      }
      if (linea) lineas.push(linea);
      if (y - lineas.length * 13 < 25) nuevaHoja();
      for (const [i, texto] of lineas.entries()) {
        hoja.drawText(limpio(texto), { x: 25, y, size: 9, font: i === 0 ? bold : font });
        y -= 13;
      }
      y -= 8;
    }
  }
  const pagos = datos.pago.pagos || [];
  if (pagos.length > 1) {
    let hoja, y;
    const nuevaHoja = () => {
      hoja = pdf.addPage([WIDTH, HEIGHT]);
      hoja.drawText('ANEXO DE COMPROBANTES BANCARIOS', { x: 25, y: HEIGHT - 32, size: 11, font: bold });
      hoja.drawText(limpio(datos.numero), { x: 25, y: HEIGHT - 47, size: 9, font });
      y = HEIGHT - 72;
    };
    nuevaHoja();
    pagos.forEach((pago, i) => {
      const lineas = [];
      let linea = `Nro. ${i + 1}  `;
      for (const letra of limpio(pago.comprobante)) {
        if (font.widthOfTextAtSize(linea + letra, 9) > WIDTH - 50) { lineas.push(linea); linea = ''; }
        linea += letra;
      }
      lineas.push(linea, limpio(`${pago.banco} | Depósito ${pago.fechaPago} | Bs ${moneda(pago.monto)}`), `Presentación presencial: ${pago.fechaPresencial}`);
      if (y - lineas.length * 13 < 25) nuevaHoja();
      for (const texto of lineas) { hoja.drawText(texto, { x: 25, y, size: 9, font }); y -= 13; }
      y -= 8;
    });
  }
  pdf.setTitle(`Recibo AF-06 ${datos.numero}`); pdf.setCreationDate(new Date(datos.fecha));
  return Buffer.from(await pdf.save());
}
module.exports = { preparar, excel, documento, WIDTH, HEIGHT };
