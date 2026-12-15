const fs = require('fs');
const path = require('path');
const { PDFDocument, rgb } = require('pdf-lib');
const fontkit = require('@pdf-lib/fontkit');
const ApiError = require('../../utils/api-error');
const formato = require('./kardex-formato.json');
const { envolver } = require('./estado-ingresos-pdf');

const PAGINA = [1190.55, 841.89]; // A3 horizontal, conserva A:S sin cortes entre columnas.
const temas = ['FFFFFF', '000000', 'E7E6E6', '44546A', '4472C4'];
const color = c => {
  const h = c?.argb?.slice(-6) || temas[c?.theme] || '000000';
  if (c?.theme === 4 && c.tint < 0) return rgb(48 / 255, 84 / 255, 150 / 255);
  return rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
};
const dinero = v => v === null || v === undefined ? 'Sin dato' : new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v));
const mostrar = (v, tipo) => {
  if (v === null || v === undefined || v === '') return 'Sin dato';
  if (tipo === 'dinero') return dinero(v);
  if (tipo === 'fecha' && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) return v.split('-').reverse().join('/');
  return String(v);
};
function combinar(referencia) {
  const partes = referencia.split(':').map(c => ({ col: c.match(/^[A-Z]+/)[0].charCodeAt(0) - 64, fila: Number(c.match(/\d+$/)[0]) }));
  return { col: partes[0].col, fila: partes[0].fila, finCol: partes[1].col, finFila: partes[1].fila };
}
async function generar(datos) {
  const pdf = await PDFDocument.create(); pdf.registerFontkit(fontkit);
  const regular = process.env.KARDEX_FONT_REGULAR || path.join(process.env.WINDIR || 'C:/Windows', 'Fonts/calibri.ttf');
  const negrita = process.env.KARDEX_FONT_BOLD || path.join(process.env.WINDIR || 'C:/Windows', 'Fonts/calibrib.ttf');
  if (!fs.existsSync(regular) || !fs.existsSync(negrita)) throw new ApiError(503, 'kardex_tipografia_no_disponible', 'El formato de impresión no está disponible. Consulte al administrador.');
  const normal = await pdf.embedFont(fs.readFileSync(regular), { subset: true });
  const bold = await pdf.embedFont(fs.readFileSync(negrita), { subset: true });
  const logo = await pdf.embedPng(fs.readFileSync(path.join(__dirname, 'plantillas/kardex-logo.png')));
  pdf.setTitle(formato.titulo); pdf.setAuthor('INTEGRA - CSCyRA');
  const ancho = formato.anchoColumna, izquierda = 50.4, arriba = PAGINA[1] - 54;
  const combinadas = formato.combinadas.map(combinar);
  const alturas = [...formato.alturas];
  // Mantiene las posiciones del formato; sólo crece una fila si un valor no cabe.
  const campos = formato.campos.map(c => {
    const etiquetaW = bold.widthOfTextAtSize(c.etiqueta, 12);
    const inicio = Math.max((c.inicio - 1) * ancho, (c.col - 1) * ancho + etiquetaW + 6);
    const disponible = c.fin * ancho - inicio - 3;
    const lineas = envolver(mostrar(datos.empresa[c.clave]), normal, 10, disponible);
    alturas[c.fila - 1] = Math.max(alturas[c.fila - 1], lineas.length * 12 + 4);
    return { ...c, inicioColumna: c.inicio, inicio, lineas };
  });
  // La plantilla no configura anchos personalizados; respetamos el ancho estándar.
  // Los títulos agrupados crecen lo mínimo para no perder palabras al imprimir.
  alturas[6] = Math.max(alturas[6], ...formato.celdas.filter(c => c.fila === 7).map(c => {
    const merge = combinadas.find(m => m.fila === c.fila && m.col === c.col);
    if (merge?.finFila === 8) return 0;
    return envolver(c.texto, bold, 12, ((merge?.finCol || c.col) - c.col + 1) * ancho - 6).length * 14 + 6;
  }));
  alturas[7] = Math.max(alturas[7], ...formato.celdas.filter(c => c.fila >= 7).map(c => {
    const merge = combinadas.find(m => m.fila === c.fila && m.col === c.col);
    const w = ((merge?.finCol || c.col) - c.col + 1) * ancho;
    const minimo = envolver(c.texto, bold, c.font?.size || 12, w - 6).length * 14 + 6;
    return merge?.finFila === 8 ? minimo - alturas[6] : c.fila === 8 ? minimo : 0;
  }));
  const ys = [arriba]; alturas.forEach(h => ys.push(ys[ys.length - 1] - h));
  let pagina, y;
  const pintarTexto = (valor, x, top, w, h, font, size, align = 'left', tinta = rgb(0, 0, 0), underline = false) => {
    const lineas = Array.isArray(valor) ? valor : envolver(valor, font, size, w - 6);
    const paso = size * 1.16;
    let baseline = top - (h - lineas.length * paso) / 2 - size;
    for (const linea of lineas) {
      const len = font.widthOfTextAtSize(linea, size);
      const tx = align === 'center' ? x + (w - len) / 2 : align === 'right' ? x + w - len - 3 : x + 3;
      pagina.drawText(linea, { x: tx, y: baseline, font, size, color: tinta });
      if (underline) pagina.drawLine({ start: { x: tx, y: baseline - 2 }, end: { x: tx + len, y: baseline - 2 }, thickness: size / 20, color: tinta });
      baseline -= paso;
    }
  };
  const borde = (x, top, w, h, lados) => {
    const puntos = { top: [[x, top], [x + w, top]], bottom: [[x, top - h], [x + w, top - h]], left: [[x, top], [x, top - h]], right: [[x + w, top], [x + w, top - h]] };
    for (const [lado, b] of Object.entries(lados || {})) {
      if (!b.style || !puntos[lado]) continue;
      const [a, z] = puntos[lado]; pagina.drawLine({ start: { x: a[0], y: a[1] }, end: { x: z[0], y: z[1] }, thickness: b.style === 'medium' ? 1.5 : .5, color: color(b.color) });
    }
  };
  const nueva = () => {
    pagina = pdf.addPage(PAGINA);
    for (const c of formato.celdas) {
      const merge = combinadas.find(m => m.fila === c.fila && m.col === c.col);
      const etiqueta = campos.find(v => v.fila === c.fila && v.col === c.col);
      const campo = campos.find(v => v.fila === c.fila && v.inicioColumna === c.col && !c.texto);
      const xRelativo = campo?.inicio ?? (c.col - 1) * ancho;
      const w = etiqueta ? etiqueta.inicio - xRelativo : (merge?.finCol || c.col) * ancho - xRelativo;
      const h = alturas.slice(c.fila - 1, merge?.finFila || c.fila).reduce((s, v) => s + v, 0);
      const x = izquierda + xRelativo, top = ys[c.fila - 1];
      if (c.fill?.pattern === 'solid') pagina.drawRectangle({ x, y: top - h, width: w, height: h, color: color(c.fill.fgColor) });
      borde(x, top, w, h, c.border);
      if (c.texto) pintarTexto(c.texto, x, top, w, h, c.font?.bold ? bold : normal, c.font?.size || 12, c.alignment?.horizontal, color(c.font?.color), !!c.font?.underline);
    }
    for (const c of campos) pintarTexto(c.lineas, izquierda + c.inicio, ys[c.fila - 1], c.fin * ancho - c.inicio, alturas[c.fila - 1], normal, 10);
    const l = formato.logo;
    const offsetY = n => { const i = Math.floor(n); return alturas.slice(0, i).reduce((s, h) => s + h, 0) + (n - i) * alturas[i]; };
    const topLogo = arriba - offsetY(l.y), hLogo = offsetY(l.abajo) - offsetY(l.y);
    pagina.drawImage(logo, { x: izquierda + l.x * ancho, y: topLogo - hLogo, width: (l.derecha - l.x) * ancho, height: hLogo });
    y = ys[8] - alturas[8]; // Fila 9 vacía, tal como la referencia.
  };
  nueva();
  const filas = datos.registros.length ? datos.registros : [];
  const cantidad = Math.max(6, filas.length);
  for (let i = 0; i < cantidad; i++) {
    const r = filas[i];
    const ls = formato.columnas.map(c => envolver(r ? mostrar(r.campos[c.clave], c.tipo) : '', normal, 10, ancho - 6));
    const h = Math.max(formato.alturas[9], ...ls.map(l => l.length * 11.6 + 4));
    if (y - h < 54) nueva();
    for (let j = 0; j < 19; j++) {
      const x = izquierda + j * ancho;
      borde(x, y, ancho, h, formato.filaDatos.border);
      pintarTexto(ls[j], x, y, ancho, h, normal, 10, formato.columnas[j].tipo === 'dinero' || formato.columnas[j].tipo === 'numero' ? 'right' : 'left');
    }
    y -= h;
  }
  // No se agregan columnas, resúmenes ni sellos que cambien el aspecto de la plantilla.
  return Buffer.from(await pdf.save());
}
module.exports = { generar, PAGINA, mostrar };
