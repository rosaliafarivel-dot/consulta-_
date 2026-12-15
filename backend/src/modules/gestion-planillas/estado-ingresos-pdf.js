const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { Prisma } = require('.prisma/integra-app-client');
const formato = require('./estado-ingresos-formato.json');

// A1 horizontal: conserva las 32 columnas juntas y las proporciones del Excel,
// sin reducir los textos al tamaño ilegible de su escala de impresión del 12%.
const PAGINA = [2383.94, 1683.78];
const MARGEN = 28;
const PALETA = {
  cabecera: rgb(41 / 255, 76 / 255, 99 / 255),
  texto: rgb(36 / 255, 55 / 255, 70 / 255),
  borde: rgb(130 / 255, 151 / 255, 166 / 255),
  total: rgb(232 / 255, 240 / 255, 245 / 255),
  blanco: rgb(1, 1, 1),
};
const texto = v => String(v ?? 'Sin dato').replace(/[^\x20-\x7e\xa0-\xff\n]/g, ' ');
const dinero = v => v == null ? 'Sin dato' : new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v));
const fecha = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v).split('-').reverse().join('/') : v;

function envolver(valor, font, size, ancho) {
  const lineas = [];
  for (const parrafo of texto(valor).split('\n')) {
    let linea = '';
    for (const palabra of parrafo.trim().split(/\s+/)) {
      const candidato = linea ? linea + ' ' + palabra : palabra;
      if (font.widthOfTextAtSize(candidato, size) <= ancho) { linea = candidato; continue; }
      if (linea) { lineas.push(linea); linea = ''; }
      for (const caracter of palabra) {
        if (linea && font.widthOfTextAtSize(linea + caracter, size) > ancho) { lineas.push(linea); linea = ''; }
        linea += caracter;
      }
    }
    lineas.push(linea);
  }
  return lineas;
}

function totales(registros) {
  return Object.fromEntries(formato.columnas.map(c => {
    if (c.tipo !== 'dinero' && c.clave !== 'trabajadores') return [c.clave, null];
    const valores = registros.map(r => r.campos[c.clave]);
    // Un total incompleto no se publica como un cero o una suma aparentemente completa.
    if (!valores.length || valores.some(v => v === null || v === undefined || v === '')) return [c.clave, null];
    const suma = valores.reduce((s, v) => s.plus(v), new Prisma.Decimal(0));
    return [c.clave, suma.toFixed(c.tipo === 'dinero' ? 2 : 0)];
  }));
}

async function generar(resultado) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Estado de Ingresos Diarios - CSCyRA');
  pdf.setAuthor('INTEGRA - CSCyRA');
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const fuerte = await pdf.embedFont(StandardFonts.HelveticaBold);
  let logo = null;
  const rutaLogo = path.join(__dirname, 'plantillas/kardex-logo.png');
  if (fs.existsSync(rutaLogo)) {
    logo = await pdf.embedPng(fs.readFileSync(rutaLogo));
  }
  const [ancho, alto] = PAGINA;
  const util = ancho - MARGEN * 2;
  const sumaAnchos = formato.columnas.reduce((s, c) => s + c.ancho, 0);
  const columnas = formato.columnas.map(c => ({ ...c, anchoPdf: c.ancho / sumaAnchos * util }));
  const xs = [MARGEN];
  columnas.forEach(c => xs.push(xs[xs.length - 1] + c.anchoPdf));
  const tamano = 9;
  const interlinea = 11;
  const altoGrupo = 27;
  const lineasCabecera = columnas.map(c => envolver(c.encabezado, fuerte, tamano, c.anchoPdf - 10));
  const altoCabecera = Math.max(
    ...lineasCabecera.map((ls, i) => ls.length * interlinea + 16 + (i >= 11 && i <= 26 ? altoGrupo : 0))
  );
  let pagina, y;
  const celda = (x, top, w, h, lineas, { header = false, total = false, alinear = 'left', bold = false } = {}) => {
    const font = header || bold || total ? fuerte : normal;
    pagina.drawRectangle({ x, y: top - h, width: w, height: h, color: header ? PALETA.cabecera : total ? PALETA.total : PALETA.blanco,
      borderColor: PALETA.borde, borderWidth: header ? .65 : .45 });
    let baseline = top - (h - lineas.length * interlinea) / 2 - tamano;
    for (const linea of lineas) {
      const longitud = font.widthOfTextAtSize(linea, tamano);
      const tx = alinear === 'center' ? x + (w - longitud) / 2 : alinear === 'right' ? x + w - longitud - 5 : x + 5;
      pagina.drawText(linea, { x: tx, y: baseline, font, size: tamano, color: header ? PALETA.blanco : PALETA.texto });
      baseline -= interlinea;
    }
  };
  const linea = (valor, size, bold = false, center = false, paso = size + 8, xOffset = MARGEN) => {
    const font = bold ? fuerte : normal;
    const ls = envolver(valor, font, size, util);
    for (const l of ls) {
      pagina.drawText(l, { x: center ? (ancho - font.widthOfTextAtSize(l, size)) / 2 : xOffset, y: y - size, size, font, color: PALETA.texto });
      y -= paso;
    }
  };
  const nueva = () => {
    pagina = pdf.addPage(PAGINA); y = alto - MARGEN;
    if (logo) {
      const hLogo = 42;
      const wLogo = hLogo * (logo.width / logo.height);
      pagina.drawImage(logo, { x: MARGEN, y: y - hLogo, width: wLogo, height: hLogo });
      const xTexto = MARGEN + wLogo + 14;
      linea(formato.institucion, 16, true, false, 20, xTexto);
      linea(formato.area, 11, true, false, 24, xTexto);
      y = Math.min(y, alto - MARGEN - hLogo - 12);
    } else {
      linea(formato.institucion, 17, true);
      linea(formato.area, 12, true);
    }
    linea('-', 10, false, true, 14);
    linea(formato.titulo, 15, true, true, 24);
    const q = resultado.filtros || {};
    const periodo = q.desde && q.desde === q.hasta ? `DEL ${fecha(q.desde)}`
      : `${q.desde ? 'DESDE ' + fecha(q.desde) : 'DESDE EL INICIO'} ${q.hasta ? 'HASTA ' + fecha(q.hasta) : 'HASTA LA FECHA DE CONSULTA'}`;
    linea(`INGRESOS DIARIOS ${periodo}`, 12, true, true);
    linea(`Fecha de referencia: ${q.fecha === 'deposito' ? 'depósito' : 'recibo'} | Empresa / comprobante: ${q.q || 'Todos'} | Rubro: ${q.rubro || 'Todos'} | Período de planilla: ${q.periodo || 'Todos'} | Pagos completos`, 10);
    linea(`${resultado.total} recibos | Cobrado: Bs ${dinero(resultado.resumen.cobrado)} | Liquidado: Bs ${dinero(resultado.resumen.liquidado)}`, 11, true);
    y -= 5;
    for (let i = 0; i < columnas.length; i++) {
      if (i >= 11 && i <= 26) {
        celda(xs[i], y - altoGrupo, columnas[i].anchoPdf, altoCabecera - altoGrupo, lineasCabecera[i], { header: true, alinear: 'center' });
      } else if (i === 4) {
        // F6 está vacío y F7 contiene RUBRO en el original.
        celda(xs[i], y, columnas[i].anchoPdf, altoGrupo, [''], { header: true });
        celda(xs[i], y - altoGrupo, columnas[i].anchoPdf, altoCabecera - altoGrupo, lineasCabecera[i], { header: true, alinear: 'center' });
      } else celda(xs[i], y, columnas[i].anchoPdf, altoCabecera, lineasCabecera[i], { header: true, alinear: 'center' });
    }
    celda(xs[11], y, xs[27] - xs[11], altoGrupo, envolver(formato.grupoAportes, fuerte, tamano, xs[27] - xs[11] - 10), { header: true, alinear: 'center' });
    y -= altoCabecera;
  };
  const valores = (r, total = false) => columnas.map(c => {
    const v = r[c.clave];
    return envolver(c.tipo === 'dinero' ? dinero(v) : c.tipo === 'fecha' ? fecha(v) : v, total ? fuerte : normal, tamano, c.anchoPdf - 10);
  });
  const fila = (campos, total = false) => {
    const lineas = valores(campos, total);
    const h = Math.max(28, ...lineas.map(l => l.length * interlinea + 12));
    if (y - h < 65) nueva();
    if (h > y - 65) throw new Error('Un registro supera el espacio imprimible. Revise la longitud de sus campos.');
    for (let i = 0; i < columnas.length; i++) celda(xs[i], y, columnas[i].anchoPdf, h, lineas[i], {
      total, alinear: columnas[i].tipo === 'dinero' || columnas[i].tipo === 'numero' ? 'right' : columnas[i].tipo === 'fecha' ? 'center' : 'left',
    });
    y -= h;
  };
  nueva();
  for (const r of resultado.registros) fila(r.campos);
  const suma = totales(resultado.registros);
  // El rótulo G:J se conserva como bloque combinado en el pie del Excel.
  const lineasTotales = valores(suma, true);
  const hTotal = 30;
  if (y - hTotal < 65) nueva();
  for (let i = 0; i < columnas.length; i++) {
    if (i >= 5 && i <= 8) continue;
    const numerica = columnas[i].tipo === 'dinero' || columnas[i].clave === 'trabajadores';
    celda(xs[i], y, columnas[i].anchoPdf, hTotal, numerica ? lineasTotales[i] : [''], { total: true, alinear: 'right' });
  }
  celda(xs[5], y, xs[9] - xs[5], hTotal, ['TOTAL INGRESOS'], { total: true, alinear: 'center' });
  const emitido = new Intl.DateTimeFormat('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'short', timeStyle: 'short' }).format(new Date(resultado.consultadoEn));
  for (const [i, p] of pdf.getPages().entries()) {
    p.drawText(`INTEGRA | ${emitido} (Bolivia) | Página ${i + 1} de ${pdf.getPageCount()} | A1 horizontal`, { x: MARGEN, y: 37, size: 10, font: normal, color: PALETA.texto });
    p.drawText('Sin dato = información pendiente; no equivale a cero. Encabezados conservados del formato institucional. Las diferencias no generan cargos automáticos al cajero.', { x: MARGEN, y: 20, size: 9, font: normal, color: PALETA.texto });
  }
  return Buffer.from(await pdf.save());
}
module.exports = { generar, envolver, totales, PAGINA };
