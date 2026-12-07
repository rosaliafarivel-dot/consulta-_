/**
 * Generadores de PDF (pdf-lib) y Excel (exceljs) para Almacén de Medicamentos.
 * Replica exactamente la estructura, colores (#0b3d62 / #ed5b00), logotipos,
 * tablas con bordes, totales literales y firmas de las plantillas Blade de Laravel.
 */

const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const ExcelJS = require('exceljs');

const ASSETS_DIR = path.join(__dirname, 'assets');
const LOGO_CAJA_PATH = path.join(ASSETS_DIR, 'logo-caminos-ra-pdf.jpg');
const LOGO_SISTEMAS_PATH = path.join(ASSETS_DIR, 'logo-sistemas-la-paz.jpg');

// Colores institucionales exactos de los Blade PDF de Laravel
const COLOR_NAVY = rgb(0.043, 0.239, 0.384); // #0b3d62
const COLOR_NARANJA_NOTA = rgb(0.929, 0.357, 0.0); // #ed5b00
const COLOR_OSCURO = rgb(0.133, 0.133, 0.133); // #222222
const COLOR_GRIS_SUB = rgb(0.4, 0.467, 0.533); // #667788
const COLOR_BORDE_META = rgb(0.749, 0.788, 0.824); // #bfc9d2
const COLOR_BORDE_TABLA = rgb(0.604, 0.655, 0.698); // #9aa7b2
const COLOR_FONDO_TOTAL = rgb(0.969, 0.969, 0.969); // #f7f7f7
const COLOR_INGRESO = rgb(0.031, 0.498, 0.247); // #087f3f
const COLOR_SALIDA = rgb(0.776, 0.29, 0.0); // #c64a00

// ── Conversión de montos a literal en español (Bolivianos) ───────────────────

const UNIDADES = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
const ESPECIALES = [
  'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE',
  'DIECISEIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE',
];
const DECENAS = [
  '', '', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA',
  'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA',
];
const CENTENAS = [
  '', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS',
  'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS',
];

function convertirMenorMil(n) {
  if (n === 0) return '';
  if (n === 100) return 'CIEN';
  const c = Math.floor(n / 100);
  const resto = n % 100;
  let texto = c > 0 ? CENTENAS[c] : '';

  if (resto > 0) {
    if (texto) texto += ' ';
    if (resto < 10) {
      texto += UNIDADES[resto];
    } else if (resto < 20) {
      texto += ESPECIALES[resto - 10];
    } else if (resto < 30) {
      texto += resto === 20 ? 'VEINTE' : `VEINTI${UNIDADES[resto - 20]}`;
    } else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      texto += u > 0 ? `${DECENAS[d]} Y ${UNIDADES[u]}` : DECENAS[d];
    }
  }
  return texto;
}

function numeroEnLetras(entero) {
  if (entero === 0) return 'CERO';
  const millones = Math.floor(entero / 1000000);
  const miles = Math.floor((entero % 1000000) / 1000);
  const resto = entero % 1000;
  const partes = [];

  if (millones > 0) {
    partes.push(millones === 1 ? 'UN MILLON' : `${convertirMenorMil(millones)} MILLONES`);
  }
  if (miles > 0) {
    partes.push(miles === 1 ? 'MIL' : `${convertirMenorMil(miles)} MIL`);
  }
  if (resto > 0) {
    partes.push(convertirMenorMil(resto));
  }
  return partes.join(' ').trim();
}

function montoEnLetras(monto) {
  const valor = Math.max(0, Number(monto) || 0);
  const entero = Math.floor(valor);
  const centavos = Math.round((valor - entero) * 100);
  const centavosStr = String(centavos).padStart(2, '0');
  return `${numeroEnLetras(entero)} ${centavosStr}/100 BOLIVIANOS`;
}

// ── Helpers de formato idénticos a Laravel Blade ─────────────────────────────

function limpiarTextoPdf(texto, maxLen = 140) {
  const limpio = String(texto ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\xFF]/g, '')
    .trim();
  if (limpio.length <= maxLen) return limpio;
  return `${limpio.slice(0, maxLen - 1)}…`;
}

function fmtFechaLatam(valor, fallback = '—') {
  if (!valor) return fallback;
  const d = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(d.getTime())) {
    const m = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(valor);
  }
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function fmtNumEs(valor, decimales = 2) {
  const n = Number(valor) || 0;
  const fixed = n.toFixed(decimales);
  const [ent, dec] = fixed.split('.');
  const entMiles = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return dec !== undefined ? `${entMiles},${dec}` : entMiles;
}

function fmtPrecioVariableEs(valor) {
  const n = Number(valor) || 0;
  const str = String(n);
  const partes = str.split('.');
  const dec = partes[1] ? Math.max(2, Math.min(6, partes[1].replace(/0+$/, '').length)) : 2;
  return fmtNumEs(n, dec);
}

function describirProducto(med) {
  if (!med) return '—';
  const nombre = String(med.nombre || '').trim();
  const conc = String(med.concentracion || '').trim();
  if (conc && !nombre.toLowerCase().includes(conc.toLowerCase())) {
    return `${nombre} ${conc}`;
  }
  return nombre || '—';
}

async function cargarLogos(pdfDoc) {
  let logoCaja = null;
  let logoSistemas = null;
  if (fs.existsSync(LOGO_CAJA_PATH)) {
    logoCaja = await pdfDoc.embedJpg(fs.readFileSync(LOGO_CAJA_PATH));
  }
  if (fs.existsSync(LOGO_SISTEMAS_PATH)) {
    logoSistemas = await pdfDoc.embedJpg(fs.readFileSync(LOGO_SISTEMAS_PATH));
  }
  return { logoCaja, logoSistemas };
}

async function crearContextoPdf({ titulo, horizontal = false, recuadroNota = null }) {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const { logoCaja, logoSistemas } = await cargarLogos(pdfDoc);
  const size = horizontal ? [792, 612] : [612, 792];
  const marginX = 22;

  const nuevaPagina = () => {
    const page = pdfDoc.addPage(size);
    const { width, height } = page.getSize();
    const topY = height - 20;

    // Logo Caja izquierda
    if (logoCaja) {
      const dims = logoCaja.scaleToFit(72, 40);
      page.drawImage(logoCaja, { x: marginX, y: topY - dims.height, width: dims.width, height: dims.height });
    }

    // Título centrado en #0b3d62
    const tituloLimpio = limpiarTextoPdf(titulo, 80);
    const tituloAncho = fontBold.widthOfTextAtSize(tituloLimpio, 11);
    const centroX = recuadroNota ? (width - 170) / 2 + 25 : width / 2;
    page.drawText(tituloLimpio, {
      x: Math.max(marginX + 80, centroX - tituloAncho / 2),
      y: topY - 22,
      size: 11,
      font: fontBold,
      color: COLOR_NAVY,
    });

    // Recuadro derecho de Número de Nota (cuando aplica)
    if (recuadroNota) {
      const boxW = 148;
      const boxX = width - marginX - boxW;
      const boxTop = topY;
      page.drawRectangle({
        x: boxX,
        y: boxTop - 16,
        width: boxW,
        height: 16,
        color: COLOR_NAVY,
        borderColor: COLOR_NAVY,
        borderWidth: 1.2,
      });
      const lbl = limpiarTextoPdf(recuadroNota.etiqueta, 30);
      const lblW = fontBold.widthOfTextAtSize(lbl, 7.5);
      page.drawText(lbl, {
        x: boxX + (boxW - lblW) / 2,
        y: boxTop - 11,
        size: 7.5,
        font: fontBold,
        color: rgb(1, 1, 1),
      });

      page.drawRectangle({
        x: boxX,
        y: boxTop - 40,
        width: boxW,
        height: 24,
        borderColor: COLOR_NAVY,
        borderWidth: 1.2,
      });
      const num = limpiarTextoPdf(recuadroNota.numero, 22);
      const numW = fontBold.widthOfTextAtSize(num, 12.5);
      page.drawText(num, {
        x: boxX + (boxW - numW) / 2,
        y: boxTop - 32,
        size: 12.5,
        font: fontBold,
        color: COLOR_NARANJA_NOTA,
      });
    }

    // Línea divisoria inferior de cabecera (#0b3d62, 2px)
    const lineaHeaderY = topY - 46;
    page.drawLine({
      start: { x: marginX, y: lineaHeaderY },
      end: { x: width - marginX, y: lineaHeaderY },
      thickness: 1.8,
      color: COLOR_NAVY,
    });

    return { page, width, height, y: lineaHeaderY - 12 };
  };

  const dibujarPieInstitucional = (page, width) => {
    const footerY = 44;
    page.drawLine({
      start: { x: marginX, y: footerY + 18 },
      end: { x: width - marginX, y: footerY + 18 },
      thickness: 1.6,
      color: COLOR_NAVY,
    });
    page.drawText('Documento generado por el Sistema de Gestión de Almacén', {
      x: width * 0.25,
      y: footerY + 6,
      size: 7,
      font,
      color: COLOR_GRIS_SUB,
    });
    page.drawText('Caja de Salud de Caminos y R.A.', {
      x: width * 0.31,
      y: footerY - 4,
      size: 7,
      font,
      color: COLOR_GRIS_SUB,
    });
    if (logoSistemas) {
      const dims = logoSistemas.scaleToFit(95, 28);
      page.drawImage(logoSistemas, {
        x: width - marginX - dims.width,
        y: footerY - 10,
        width: dims.width,
        height: dims.height,
      });
    }
  };

  return { pdfDoc, font, fontBold, marginX, nuevaPagina, dibujarPieInstitucional };
}

function dibujarCajaMetadatos(ctx, filasMeta) {
  const { page, width } = ctx.actual;
  const usableW = width - ctx.marginX * 2;
  let y = ctx.actual.y;
  const rowH = 16;

  for (const fila of filasMeta) {
    const colW = fila.length === 1 ? usableW : usableW / 2;
    fila.forEach((celda, idx) => {
      const x = ctx.marginX + idx * colW;
      page.drawRectangle({
        x,
        y: y - rowH,
        width: colW,
        height: rowH,
        borderColor: COLOR_BORDE_META,
        borderWidth: 0.7,
      });
      const label = `${celda.label}: `;
      const labelW = ctx.fontBold.widthOfTextAtSize(label, 7.5);
      page.drawText(limpiarTextoPdf(label, 40), {
        x: x + 5,
        y: y - 11,
        size: 7.5,
        font: ctx.fontBold,
        color: COLOR_NAVY,
      });
      page.drawText(limpiarTextoPdf(celda.valor, celda.label === 'Respaldo' ? 150 : 62), {
        x: x + 5 + labelW,
        y: y - 11,
        size: 7.5,
        font: ctx.font,
        color: COLOR_OSCURO,
      });
    });
    y -= rowH;
  }

  ctx.actual.y = y - 10;
  return ctx.actual.y;
}

function dibujarTablaConBordes(ctx, columnas, filas, filaTotal = null) {
  let { page, width } = ctx.actual;
  const usableW = width - ctx.marginX * 2;
  const sumaAnchos = columnas.reduce((acc, c) => acc + c.peso, 0);
  const cols = columnas.map((c) => ({ ...c, ancho: (c.peso / sumaAnchos) * usableW }));
  let y = ctx.actual.y;
  const rowH = 15;

  const dibujarHeader = () => {
    let x = ctx.marginX;
    for (const col of cols) {
      page.drawRectangle({
        x,
        y: y - rowH,
        width: col.ancho,
        height: rowH,
        color: COLOR_NAVY,
        borderColor: COLOR_BORDE_TABLA,
        borderWidth: 0.6,
      });
      page.drawText(limpiarTextoPdf(col.titulo, 26), {
        x: x + 3,
        y: y - 10,
        size: 6.8,
        font: ctx.fontBold,
        color: rgb(1, 1, 1),
      });
      x += col.ancho;
    }
    y -= rowH;
  };

  dibujarHeader();

  for (const fila of filas) {
    if (y < 90) {
      ctx.dibujarPieInstitucional(page, width);
      ctx.actual = ctx.nuevaPagina();
      ({ page, width } = ctx.actual);
      y = ctx.actual.y;
      dibujarHeader();
    }

    let x = ctx.marginX;
    for (const col of cols) {
      page.drawRectangle({
        x,
        y: y - rowH,
        width: col.ancho,
        height: rowH,
        borderColor: COLOR_BORDE_TABLA,
        borderWidth: 0.6,
      });
      const val = limpiarTextoPdf(fila[col.clave], col.maxLen || 36);
      const fontCell = col.bold ? ctx.fontBold : ctx.font;
      const colorCell = fila[`_color_${col.clave}`] || COLOR_OSCURO;
      let textX = x + 3;
      if (col.align === 'right') {
        const w = fontCell.widthOfTextAtSize(val, 6.8);
        textX = Math.max(x + 2, x + col.ancho - w - 3);
      } else if (col.align === 'center') {
        const w = fontCell.widthOfTextAtSize(val, 6.8);
        textX = Math.max(x + 2, x + (col.ancho - w) / 2);
      }
      page.drawText(val, { x: textX, y: y - 10, size: 6.8, font: fontCell, color: colorCell });
      x += col.ancho;
    }
    y -= rowH;
  }

  if (filaTotal) {
    if (y < 90) {
      ctx.dibujarPieInstitucional(page, width);
      ctx.actual = ctx.nuevaPagina();
      ({ page, width } = ctx.actual);
      y = ctx.actual.y;
    }
    let x = ctx.marginX;
    for (const col of cols) {
      page.drawRectangle({
        x,
        y: y - rowH,
        width: col.ancho,
        height: rowH,
        color: COLOR_FONDO_TOTAL,
        borderColor: COLOR_BORDE_TABLA,
        borderWidth: 0.6,
      });
      const val = filaTotal[col.clave] !== undefined ? limpiarTextoPdf(filaTotal[col.clave], 24) : '';
      if (val) {
        const w = ctx.fontBold.widthOfTextAtSize(val, 7);
        const textX = col.align === 'right' ? Math.max(x + 2, x + col.ancho - w - 3) : x + 3;
        page.drawText(val, { x: textX, y: y - 10, size: 7, font: ctx.fontBold, color: COLOR_OSCURO });
      }
      x += col.ancho;
    }
    y -= rowH;
  }

  ctx.actual.y = y - 10;
  return ctx.actual.y;
}

// ── PDFs Específicos (Estructura idéntica a Blade/DomPDF de Laravel) ─────────

async function generarPdfNotaIngreso(ingreso) {
  const ctx = await crearContextoPdf({
    titulo: 'NOTA DE INGRESO A ALMACÉN',
    recuadroNota: { etiqueta: 'N.º DE NOTA DE INGRESO', numero: ingreso.numeroNota },
  });
  ctx.actual = ctx.nuevaPagina();

  dibujarCajaMetadatos(ctx, [
    [{ label: 'Fecha', valor: fmtFechaLatam(ingreso.fechaIngreso) }, { label: 'Almacén', valor: ingreso.almacen }],
    [{ label: 'Procedencia / proveedor', valor: ingreso.proveedor?.nombre || '—' }, { label: 'Tipo de ingreso', valor: ingreso.tipoIngreso || '—' }],
    [{ label: 'N.º remisión', valor: ingreso.numeroRemision || '—' }, { label: 'N.º factura', valor: ingreso.numeroFactura || '—' }],
    [{ label: 'N.º de Orden de Compra', valor: ingreso.numeroOrdenCompra || '—' }],
  ]);

  // En reembolso agrupa por productoId igual que nota-ingreso.blade.php
  let itemsMostrar = ingreso.lotes || [];
  if (ingreso.tipoIngreso === 'reembolso') {
    const mapa = new Map();
    for (const l of itemsMostrar) {
      const key = l.productoId;
      if (!mapa.has(key)) {
        mapa.set(key, {
          producto: l.producto,
          lotesCod: [],
          fechaVencimiento: l.fechaVencimiento,
          cantidadInicial: 0,
          importeTotal: 0,
        });
      }
      const g = mapa.get(key);
      if (l.codigoLote) g.lotesCod.push(l.codigoLote);
      g.cantidadInicial += Number(l.cantidadInicial || 0);
      g.importeTotal += Number(l.importeTotal || 0);
    }
    itemsMostrar = Array.from(mapa.values()).map((g) => ({
      producto: g.producto,
      codigoLote: [...new Set(g.lotesCod)].join(', ') || 'REEMBOLSO',
      fechaVencimiento: g.fechaVencimiento,
      cantidadInicial: g.cantidadInicial,
      precioUnitario: g.cantidadInicial > 0 ? g.importeTotal / g.cantidadInicial : 0,
      importeTotal: g.importeTotal,
    }));
  }

  let total = 0;
  const filas = itemsMostrar.map((l) => {
    const imp = Number(l.importeTotal || 0);
    total += imp;
    return {
      partida: l.producto?.partida?.codigo || '—',
      liname: l.producto?.codigo || '—',
      descripcion: describirProducto(l.producto),
      forma: `${l.producto?.formaFarmaceutica || '—'} / ${l.producto?.unidadPresentacion || '—'}`,
      lote: l.codigoLote || '—',
      vencimiento: l.fechaVencimiento ? fmtFechaLatam(l.fechaVencimiento) : 'No aplica',
      cantidad: fmtNumEs(l.cantidadInicial, 0),
      precio: fmtPrecioVariableEs(l.precioUnitario),
      importe: fmtNumEs(imp, 2),
    };
  });

  const columnas = [
    { clave: 'partida', titulo: 'Partida', peso: 8 },
    { clave: 'liname', titulo: 'LINAME', peso: 8 },
    { clave: 'descripcion', titulo: 'Descripción / conc.', peso: 20, maxLen: 36 },
    { clave: 'forma', titulo: 'Forma / unidad', peso: 13, maxLen: 22 },
    { clave: 'lote', titulo: 'Lote', peso: 10, maxLen: 16 },
    { clave: 'vencimiento', titulo: 'Vencimiento', peso: 11 },
    { clave: 'cantidad', titulo: 'Cant.', peso: 7, align: 'right' },
    { clave: 'precio', titulo: 'P. unit. (Bs)', peso: 11, align: 'right' },
    { clave: 'importe', titulo: 'Importe (Bs)', peso: 12, align: 'right' },
  ];

  dibujarTablaConBordes(ctx, columnas, filas, {
    precio: 'TOTAL (Bs)',
    importe: fmtNumEs(total, 2),
  });

  const { page, width } = ctx.actual;
  let y = ctx.actual.y;
  const literal = montoEnLetras(total);

  page.drawText(limpiarTextoPdf(`Total literal: ${literal}`, 115), {
    x: ctx.marginX,
    y,
    size: 8,
    font: ctx.fontBold,
    color: COLOR_OSCURO,
  });
  y -= 12;
  page.drawText(limpiarTextoPdf(`Observaciones: ${ingreso.observacion || 'Sin observaciones.'}`, 115), {
    x: ctx.marginX,
    y,
    size: 7.5,
    font: ctx.font,
    color: COLOR_OSCURO,
  });

  // Línea de firma centrada: Recibido por
  y -= 36;
  const firmaW = 240;
  const firmaX = (width - firmaW) / 2;
  page.drawLine({ start: { x: firmaX, y }, end: { x: firmaX + firmaW, y }, thickness: 0.8, color: COLOR_OSCURO });
  const firmaTxt = limpiarTextoPdf(`Recibido por: ${ingreso.recibidoPor || '—'}`, 60);
  const fw = ctx.font.widthOfTextAtSize(firmaTxt, 8);
  page.drawText(firmaTxt, { x: (width - fw) / 2, y: y - 11, size: 8, font: ctx.font, color: COLOR_OSCURO });

  ctx.dibujarPieInstitucional(page, width);
  return Buffer.from(await ctx.pdfDoc.save());
}

async function generarPdfNotaSalida(salida) {
  const ctx = await crearContextoPdf({
    titulo: 'NOTA DE SALIDA DE ALMACÉN',
    recuadroNota: { etiqueta: 'N.º DE NOTA DE SALIDA', numero: String(salida.numeroSalida) },
  });
  ctx.actual = ctx.nuevaPagina();

  const regPor = salida.usuario ? `${salida.usuario.nombre || ''} ${salida.usuario.apellido || ''}`.trim() : '—';
  dibujarCajaMetadatos(ctx, [
    [{ label: 'Fecha', valor: fmtFechaLatam(salida.fechaSalida) }, { label: 'Almacén', valor: salida.almacenOrigen }],
    [{ label: 'Destino', valor: salida.unidadDestino?.nombre || '—' }, { label: 'Pedido / referencia', valor: salida.numeroPedido || '—' }],
    [{ label: 'Solicitado por', valor: salida.solicitadoPor || '—' }, { label: 'Registrado por', valor: regPor || '—' }],
  ]);

  let total = 0;
  const filas = (salida.detalles || []).map((d) => {
    const med = d.lote?.producto;
    const pu = salida.tipoSalida === 'EGRESO_REEMBOLSO' && d.precioUnitarioReembolso != null
      ? Number(d.precioUnitarioReembolso)
      : Number(d.lote?.precioUnitario || 0);
    const subtotal = Math.round(Number(d.cantidad) * pu * 100) / 100;
    total += subtotal;
    return {
      partida: med?.partida?.codigo || '—',
      liname: med?.codigo || '—',
      producto: describirProducto(med),
      lote: d.lote?.codigoLote || '—',
      vencimiento: fmtFechaLatam(d.lote?.fechaVencimiento),
      cantidad: fmtNumEs(d.cantidad, 0),
      precio: fmtPrecioVariableEs(pu),
      subtotal: fmtNumEs(subtotal, 2),
    };
  });

  const columnas = [
    { clave: 'partida', titulo: 'Partida', peso: 8 },
    { clave: 'liname', titulo: 'LINAME', peso: 9 },
    { clave: 'producto', titulo: 'Producto', peso: 25, maxLen: 42 },
    { clave: 'lote', titulo: 'Lote', peso: 11, maxLen: 16 },
    { clave: 'vencimiento', titulo: 'Vencimiento', peso: 11 },
    { clave: 'cantidad', titulo: 'Cant.', peso: 8, align: 'right' },
    { clave: 'precio', titulo: 'P. Unit. (Bs)', peso: 13, align: 'right' },
    { clave: 'subtotal', titulo: 'P. Total (Bs)', peso: 15, align: 'right' },
  ];

  dibujarTablaConBordes(ctx, columnas, filas, {
    precio: 'TOTAL (Bs)',
    subtotal: fmtNumEs(total, 2),
  });

  const { page, width } = ctx.actual;
  let y = ctx.actual.y;
  page.drawText(limpiarTextoPdf(`Total literal: ${montoEnLetras(total)}`, 115), {
    x: ctx.marginX,
    y,
    size: 8,
    font: ctx.fontBold,
    color: COLOR_OSCURO,
  });
  y -= 12;
  page.drawText(limpiarTextoPdf(`Observaciones: ${salida.observaciones || 'Sin observaciones.'}`, 115), {
    x: ctx.marginX,
    y,
    size: 7.5,
    font: ctx.font,
    color: COLOR_OSCURO,
  });

  y -= 36;
  const firmaW = 240;
  const firmaX = (width - firmaW) / 2;
  page.drawLine({ start: { x: firmaX, y }, end: { x: firmaX + firmaW, y }, thickness: 0.8, color: COLOR_OSCURO });
  const firmaTxt = limpiarTextoPdf(`Entregado por: ${regPor || '—'}`, 60);
  const fw = ctx.font.widthOfTextAtSize(firmaTxt, 8);
  page.drawText(firmaTxt, { x: (width - fw) / 2, y: y - 11, size: 8, font: ctx.font, color: COLOR_OSCURO });

  ctx.dibujarPieInstitucional(page, width);
  return Buffer.from(await ctx.pdfDoc.save());
}

async function generarPdfInventario(items) {
  const conStock = items.filter((p) => Number(p.stockTotal) > 0);
  const lista = conStock.length > 0 ? conStock : items;

  const ctx = await crearContextoPdf({
    titulo: 'REPORTE DE INVENTARIO — CAJA DE SALUD DE CAMINOS Y R.A.',
    horizontal: false,
  });
  ctx.actual = ctx.nuevaPagina();

  const ahora = new Date();
  const emitido = `${fmtFechaLatam(ahora)} ${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`;
  dibujarCajaMetadatos(ctx, [
    [{ label: 'Emitido', valor: emitido }, { label: 'Productos con stock', valor: String(lista.length) }],
  ]);

  let sumaStock = 0;
  let sumaValor = 0;
  const filas = lista.map((p) => {
    const valTotal = (p.lotes || []).reduce((acc, l) => acc + Number(l.valorActual || 0), 0);
    sumaStock += Number(p.stockTotal || 0);
    sumaValor += valTotal;
    return {
      codigo: p.codigo,
      producto: describirProducto(p),
      partida: p.partida?.codigo || '—',
      grupo: p.grupoProducto || '—',
      stock: fmtNumEs(p.stockTotal, 0),
      valor: fmtNumEs(valTotal, 2),
    };
  });

  const columnas = [
    { clave: 'codigo', titulo: 'LINAME', peso: 10 },
    { clave: 'producto', titulo: 'Producto', peso: 31, maxLen: 42 },
    { clave: 'partida', titulo: 'Partida', peso: 10 },
    { clave: 'grupo', titulo: 'Grupo', peso: 19, maxLen: 26 },
    { clave: 'stock', titulo: 'Stock', peso: 10, align: 'right' },
    { clave: 'valor', titulo: 'Valor actual (Bs)', peso: 20, align: 'right' },
  ];

  dibujarTablaConBordes(ctx, columnas, filas, {
    grupo: 'TOTAL',
    stock: fmtNumEs(sumaStock, 0),
    valor: fmtNumEs(sumaValor, 2),
  });

  ctx.dibujarPieInstitucional(ctx.actual.page, ctx.actual.width);
  return Buffer.from(await ctx.pdfDoc.save());
}

async function generarPdfKardex(movimientos) {
  const ctx = await crearContextoPdf({
    titulo: 'KARDEX / MOVIMIENTOS DEL ALMACÉN',
    horizontal: false,
  });
  ctx.actual = ctx.nuevaPagina();

  dibujarCajaMetadatos(ctx, [
    [{ label: 'Emitido', valor: fmtFechaLatam(new Date()) }, { label: 'Total registros', valor: String(movimientos.length) }],
  ]);

  const filas = movimientos.map((m) => {
    const esIngreso = m.tipo === 'INGRESO' || m.tipo === 'REEMBOLSO_INGRESO';
    return {
      fecha: fmtFechaLatam(m.fecha),
      tipo: m.tipo.replace('_', ' '),
      _color_tipo: esIngreso ? COLOR_INGRESO : COLOR_SALIDA,
      referencia: m.referencia || '—',
      codigo: m.codigo || '—',
      producto: m.producto || '—',
      lote: m.lote || '—',
      cantidad: fmtNumEs(m.cantidad, 0),
      total: fmtNumEs(m.total, 2),
    };
  });

  const columnas = [
    { clave: 'fecha', titulo: 'Fecha', peso: 11 },
    { clave: 'tipo', titulo: 'Tipo', peso: 14, align: 'center', bold: true },
    { clave: 'referencia', titulo: 'Referencia', peso: 14, maxLen: 18 },
    { clave: 'codigo', titulo: 'LINAME', peso: 10 },
    { clave: 'producto', titulo: 'Producto', peso: 23, maxLen: 32 },
    { clave: 'lote', titulo: 'Lote', peso: 11, maxLen: 14 },
    { clave: 'cantidad', titulo: 'Cant.', peso: 7, align: 'right' },
    { clave: 'total', titulo: 'Total (Bs)', peso: 10, align: 'right' },
  ];

  dibujarTablaConBordes(ctx, columnas, filas);
  ctx.dibujarPieInstitucional(ctx.actual.page, ctx.actual.width);
  return Buffer.from(await ctx.pdfDoc.save());
}

async function generarPdfCierreMensual(cierre) {
  const ctx = await crearContextoPdf({
    titulo: `INVENTARIO MENSUAL — ${String(cierre.almacen || 'REGIONAL LA PAZ').toUpperCase()}`,
    horizontal: true,
  });
  ctx.actual = ctx.nuevaPagina();

  dibujarCajaMetadatos(ctx, [
    [
      { label: 'Periodo', valor: `${fmtFechaLatam(cierre.fechaDesde)} al ${fmtFechaLatam(cierre.fechaHasta)}` },
      { label: 'Estado', valor: `${cierre.estado} (${cierre.totalItems} ítems) · Saldo: Bs. ${fmtNumEs(cierre.importeSaldoMes, 2)}` },
    ],
    ...(cierre.advertencia ? [[{ label: 'Respaldo', valor: cierre.advertencia }]] : []),
  ]);

  const filas = (cierre.detalles || []).map((d) => ({
    partida: d.partidaCodigo || '—',
    codigo: d.codigo || '—',
    descripcion: d.descripcion,
    saCant: fmtNumEs(d.saldoAnteriorCantidad, 0),
    saImp: fmtNumEs(d.saldoAnteriorImporte, 2),
    ingCant: fmtNumEs(d.totalIngresosCantidad, 0),
    ingImp: fmtNumEs(d.totalIngresosImporte, 2),
    egrCant: fmtNumEs(d.egresoCantidad, 0),
    egrImp: fmtNumEs(d.egresoImporte, 2),
    smCant: fmtNumEs(d.saldoMesCantidad, 0),
    smImp: fmtNumEs(d.saldoMesImporte, 2),
  }));

  const columnas = [
    { clave: 'partida', titulo: 'Partida', peso: 6 },
    { clave: 'codigo', titulo: 'LINAME', peso: 8 },
    { clave: 'descripcion', titulo: 'Descripción y concentración', peso: 24, maxLen: 40 },
    { clave: 'saCant', titulo: 'S.Ant.C', peso: 7, align: 'right' },
    { clave: 'saImp', titulo: 'S.Ant.Bs', peso: 9, align: 'right' },
    { clave: 'ingCant', titulo: 'Ing.C', peso: 7, align: 'right' },
    { clave: 'ingImp', titulo: 'Ing.Bs', peso: 9, align: 'right' },
    { clave: 'egrCant', titulo: 'Egr.C', peso: 7, align: 'right' },
    { clave: 'egrImp', titulo: 'Egr.Bs', peso: 9, align: 'right' },
    { clave: 'smCant', titulo: 'S.Mes.C', peso: 7, align: 'right' },
    { clave: 'smImp', titulo: 'S.Mes.Bs', peso: 10, align: 'right' },
  ];

  dibujarTablaConBordes(ctx, columnas, filas);
  ctx.dibujarPieInstitucional(ctx.actual.page, ctx.actual.width);
  return Buffer.from(await ctx.pdfDoc.save());
}

// ── Excels Específicos (ExcelJS) ─────────────────────────────────────────────

function estilizarCabeceraExcel(row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B3D62' } };
  row.alignment = { vertical: 'middle', horizontal: 'center' };
}

async function generarExcelNotaIngreso(ingreso) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Nota de Ingreso');
  ws.addRow([`NOTA DE INGRESO ${ingreso.numeroNota}`, `Almacén: ${ingreso.almacen}`, `Fecha: ${fmtFechaLatam(ingreso.fechaIngreso)}`]);
  ws.addRow([`Proveedor: ${ingreso.proveedor?.nombre || '—'}`, `Factura: ${ingreso.numeroFactura || '—'}`, `Remisión: ${ingreso.numeroRemision || '—'}`]);
  ws.addRow([]);

  const header = ws.addRow(['Partida', 'LINAME', 'Producto', 'Lote', 'Vencimiento', 'Cantidad', 'Precio Unitario', 'Importe Total (Bs.)']);
  estilizarCabeceraExcel(header);

  let total = 0;
  for (const l of ingreso.lotes || []) {
    const imp = Number(l.importeTotal || 0);
    total += imp;
    ws.addRow([
      l.producto?.partida?.codigo || '',
      l.producto?.codigo || '',
      describirProducto(l.producto),
      l.codigoLote,
      l.fechaVencimiento ? fmtFechaLatam(l.fechaVencimiento) : 'No aplica',
      Number(l.cantidadInicial),
      Number(l.precioUnitario),
      imp,
    ]);
  }
  ws.addRow([]);
  ws.addRow(['TOTAL', '', '', '', '', '', '', Number(total.toFixed(2))]).font = { bold: true };
  ws.addRow(['SON:', montoEnLetras(total)]).font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function generarExcelNotaSalida(salida) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Nota de Salida');
  ws.addRow([`NOTA DE SALIDA N.º ${salida.numeroSalida}`, `Fecha: ${fmtFechaLatam(salida.fechaSalida)}`, `Destino: ${salida.unidadDestino?.nombre || '—'}`]);
  ws.addRow([`Solicitado por: ${salida.solicitadoPor}`, `Entregado a: ${salida.entregadoA || '—'}`, `N.º Pedido: ${salida.numeroPedido || '—'}`]);
  ws.addRow([]);

  const header = ws.addRow(['LINAME', 'Producto', 'Lote', 'Cantidad', 'Precio Unitario', 'Importe (Bs.)']);
  estilizarCabeceraExcel(header);

  let total = 0;
  for (const d of salida.detalles || []) {
    const pu = d.precioUnitarioReembolso != null ? Number(d.precioUnitarioReembolso) : Number(d.lote?.precioUnitario || 0);
    const imp = Number((Number(d.cantidad) * pu).toFixed(2));
    total += imp;
    ws.addRow([
      d.lote?.producto?.codigo || '',
      describirProducto(d.lote?.producto),
      d.lote?.codigoLote || '',
      Number(d.cantidad),
      pu,
      imp,
    ]);
  }
  ws.addRow([]);
  ws.addRow(['TOTAL', '', '', '', '', Number(total.toFixed(2))]).font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function generarExcelInventario(items) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Inventario');
  const header = ws.addRow([
    'Código', 'Producto', 'Concentración', 'Forma', 'Grupo', 'Partida',
    'Stock Actual', 'Stock Mínimo', 'Estado Stock', 'Próx. Vencimiento', 'Estado Vencimiento',
  ]);
  estilizarCabeceraExcel(header);

  for (const p of items) {
    ws.addRow([
      p.codigo,
      p.nombre,
      p.concentracion || '',
      p.formaFarmaceutica || '',
      p.grupoProducto || '',
      p.partida?.codigo || '',
      p.stockTotal,
      p.stockMinimo,
      p.estadoStock,
      p.proximoVencimiento || '',
      p.estadoVencimiento,
    ]);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function generarExcelResumenMensual(resumen) {
  const wb = new ExcelJS.Workbook();

  const wsA = wb.addWorksheet('Tabla A - Cuenta 121');
  wsA.addRow([`RESUMEN MENSUAL CUENTA 121 — ${resumen.meta.mesNombre} ${resumen.meta.anio}`, `Almacén: ${resumen.meta.almacen}`, `Estado: ${resumen.meta.estado}`]);
  wsA.addRow(resumen.meta.advertencia ? [resumen.meta.advertencia] : []);
  const hA = wsA.addRow(['N.º', 'Partida / Grupo Oficial', 'Saldo Anterior (Bs.)', 'Transferencias (Bs.)', 'Compras Locales (Bs.)', 'Total Ingresos (Bs.)', 'Egresos (Bs.)', 'Saldo del Mes (Bs.)']);
  estilizarCabeceraExcel(hA);

  for (const r of resumen.tablaA) {
    wsA.addRow([r.numero, r.grupo, r.saldoAnterior, r.transferencias, r.comprasLocales, r.totalIngresos, r.egresos, r.saldoMes]);
  }
  wsA.addRow([
    '', 'TOTALES',
    resumen.totalesA.saldoAnterior, resumen.totalesA.transferencias, resumen.totalesA.comprasLocales,
    resumen.totalesA.totalIngresos, resumen.totalesA.egresos, resumen.totalesA.saldoMes,
  ]).font = { bold: true };

  const wsB = wb.addWorksheet('Tabla B - Físico Valorado');
  wsB.addRow([`BALANCE FISICO-VALORADO — ${resumen.meta.mesNombre} ${resumen.meta.anio}`]);
  wsB.addRow(resumen.meta.advertencia ? [resumen.meta.advertencia] : []);
  const hB = wsB.addRow([
    'N.º', 'Grupo Oficial',
    'Cant. Inicial', 'Cant. Entradas', 'Cant. Salidas', 'Cant. Final',
    'Val. Inicial (Bs.)', 'Val. Entradas (Bs.)', 'Val. Salidas (Bs.)', 'Val. Final (Bs.)',
  ]);
  estilizarCabeceraExcel(hB);

  for (const r of resumen.tablaB) {
    wsB.addRow([
      r.numero, r.grupo,
      r.cantidades.saldoInicial, r.cantidades.entradas, r.cantidades.salidas, r.cantidades.saldoFinal,
      r.valores.saldoInicial, r.valores.entradas, r.valores.salidas, r.valores.saldoFinal,
    ]);
  }
  wsB.addRow([
    '', 'TOTALES',
    resumen.totalesB.cantidades.saldoInicial, resumen.totalesB.cantidades.entradas,
    resumen.totalesB.cantidades.salidas, resumen.totalesB.cantidades.saldoFinal,
    resumen.totalesB.valores.saldoInicial, resumen.totalesB.valores.entradas,
    resumen.totalesB.valores.salidas, resumen.totalesB.valores.saldoFinal,
  ]).font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function generarExcelCierreMensual(cierre) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Cierre Mensual');
  ws.addRow([`CIERRE MENSUAL ${fmtFechaLatam(cierre.periodo)}`, `Almacén: ${cierre.almacen}`, `Estado: ${cierre.estado}`]);
  ws.addRow(cierre.advertencia ? [cierre.advertencia] : []);
  const header = ws.addRow([
    'Partida', 'Código', 'Descripción', 'Forma', 'Grupo',
    'S.Ant. Cant', 'S.Ant. Bs', 'Transf. Cant', 'Transf. Bs', 'Compra L. Cant', 'Compra L. Bs',
    'Tot.Ing. Cant', 'Tot.Ing. Bs', 'Egreso Cant', 'Egreso Bs', 'Saldo Mes Cant', 'Saldo Mes Bs',
  ]);
  estilizarCabeceraExcel(header);

  for (const d of cierre.detalles || []) {
    ws.addRow([
      d.partidaCodigo || '', d.codigo || '', d.descripcion, d.formaFarmaceutica || '', d.grupoProducto || '',
      Number(d.saldoAnteriorCantidad), Number(d.saldoAnteriorImporte),
      Number(d.transferenciaCantidad), Number(d.transferenciaImporte),
      Number(d.compraLocalCantidad), Number(d.compraLocalImporte),
      Number(d.totalIngresosCantidad), Number(d.totalIngresosImporte),
      Number(d.egresoCantidad), Number(d.egresoImporte),
      Number(d.saldoMesCantidad), Number(d.saldoMesImporte),
    ]);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

module.exports = {
  montoEnLetras,
  generarPdfNotaIngreso,
  generarPdfNotaSalida,
  generarPdfInventario,
  generarPdfKardex,
  generarPdfCierreMensual,
  generarExcelNotaIngreso,
  generarExcelNotaSalida,
  generarExcelInventario,
  generarExcelResumenMensual,
  generarExcelCierreMensual,
};
