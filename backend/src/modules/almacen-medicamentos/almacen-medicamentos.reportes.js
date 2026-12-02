/**
 * Generadores de PDF (pdf-lib) y Excel (exceljs) para Almacén de Medicamentos.
 * Reemplaza Barryvdh\DomPDF y las vistas Blade Excel de Laravel.
 */

const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const ExcelJS = require('exceljs');

const COLOR_NARANJA = rgb(0.929, 0.475, 0.0); // #ED7900
const COLOR_TEAL = rgb(0.059, 0.463, 0.431); // #0F766E
const COLOR_OSCURO = rgb(0.137, 0.11, 0.086);
const COLOR_GRIS = rgb(0.42, 0.42, 0.42);
const COLOR_LINEA = rgb(0.84, 0.84, 0.84);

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

// ── Helpers de texto seguro para fuentes Standard (WinAnsi) ──────────────────

function limpiarTextoPdf(texto, maxLen = 120) {
  const limpio = String(texto ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\xFF]/g, '')
    .trim();
  if (limpio.length <= maxLen) return limpio;
  return `${limpio.slice(0, maxLen - 1)}…`;
}

function fmtFecha(valor) {
  if (!valor) return '—';
  const d = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(d.getTime())) return String(valor).slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function fmtNum(valor, decimales = 2) {
  return (Number(valor) || 0).toFixed(decimales);
}

async function crearDocumentoPdf({ titulo, subtitulo, horizontal = false }) {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const size = horizontal ? [792, 612] : [612, 792]; // Letter

  const nuevaPagina = () => {
    const page = pdfDoc.addPage(size);
    const { width, height } = page.getSize();
    page.drawRectangle({ x: 36, y: height - 62, width: width - 72, height: 34, color: COLOR_NARANJA });
    page.drawText('CAJA DE SALUD DE CAMINOS Y R.A. — ALMACEN DE MEDICAMENTOS', {
      x: 44,
      y: height - 44,
      size: 10,
      font: fontBold,
      color: rgb(1, 1, 1),
    });
    page.drawText(limpiarTextoPdf(titulo, 90), {
      x: 44,
      y: height - 56,
      size: 8.5,
      font,
      color: rgb(1, 1, 1),
    });
    if (subtitulo) {
      page.drawText(limpiarTextoPdf(subtitulo, 110), {
        x: 36,
        y: height - 76,
        size: 8,
        font,
        color: COLOR_GRIS,
      });
    }
    return { page, width, height, y: height - 92 };
  };

  return { pdfDoc, font, fontBold, nuevaPagina };
}

function dibujarTablaPdf(ctx, columnas, filas, yInicial) {
  let { page, width, height } = ctx.actual;
  let y = yInicial;
  const xInicio = 36;
  const altoFila = 15;

  const dibujarCabecera = () => {
    page.drawRectangle({ x: xInicio, y: y - 12, width: width - 72, height: 15, color: COLOR_TEAL });
    let x = xInicio + 3;
    for (const col of columnas) {
      page.drawText(limpiarTextoPdf(col.titulo, 28), {
        x,
        y: y - 8,
        size: 7.5,
        font: ctx.fontBold,
        color: rgb(1, 1, 1),
      });
      x += col.ancho;
    }
    y -= 16;
  };

  dibujarCabecera();

  for (const fila of filas) {
    if (y < 54) {
      ctx.actual = ctx.nuevaPagina();
      ({ page, width, height } = ctx.actual);
      y = ctx.actual.y;
      dibujarCabecera();
    }

    let x = xInicio + 3;
    for (const col of columnas) {
      const val = limpiarTextoPdf(fila[col.clave], col.maxLen || 30);
      page.drawText(val, {
        x,
        y: y - 8,
        size: 7,
        font: ctx.font,
        color: COLOR_OSCURO,
      });
      x += col.ancho;
    }
    page.drawLine({
      start: { x: xInicio, y: y - 12 },
      end: { x: width - 36, y: y - 12 },
      thickness: 0.4,
      color: COLOR_LINEA,
    });
    y -= altoFila;
  }

  ctx.actual.y = y;
  return y;
}

// ── PDFs Específicos ─────────────────────────────────────────────────────────

async function generarPdfNotaIngreso(ingreso) {
  const total = (ingreso.lotes || []).reduce((acc, l) => acc + Number(l.importeTotal || 0), 0);
  const literal = montoEnLetras(total);

  const ctx = await crearDocumentoPdf({
    titulo: `NOTA DE INGRESO ${ingreso.numeroNota}`,
    subtitulo: `Almacén: ${ingreso.almacen} | Fecha: ${fmtFecha(ingreso.fechaIngreso)} | Tipo: ${ingreso.tipoIngreso}`,
  });
  ctx.actual = ctx.nuevaPagina();
  const { page } = ctx.actual;
  let y = ctx.actual.y;

  const meta = [
    `Proveedor: ${ingreso.proveedor?.nombre || '—'}`,
    `Remisión: ${ingreso.numeroRemision || '—'}   |   Factura: ${ingreso.numeroFactura || '—'}   |   O/C: ${ingreso.numeroOrdenCompra || '—'}`,
    `Recibido por: ${ingreso.recibidoPor || '—'}   |   Autorizado por: ${ingreso.autorizadoPor || '—'}`,
  ];
  for (const linea of meta) {
    page.drawText(limpiarTextoPdf(linea, 110), { x: 36, y, size: 8, font: ctx.font, color: COLOR_OSCURO });
    y -= 12;
  }
  y -= 4;

  const columnas = [
    { clave: 'codigo', titulo: 'Código', ancho: 58, maxLen: 12 },
    { clave: 'producto', titulo: 'Producto / Descripción', ancho: 175, maxLen: 38 },
    { clave: 'lote', titulo: 'Lote', ancho: 75, maxLen: 16 },
    { clave: 'vencimiento', titulo: 'Venc.', ancho: 58, maxLen: 10 },
    { clave: 'cantidad', titulo: 'Cant.', ancho: 45, maxLen: 10 },
    { clave: 'precio', titulo: 'P. Unit.', ancho: 62, maxLen: 14 },
    { clave: 'importe', titulo: 'Importe Bs.', ancho: 67, maxLen: 14 },
  ];

  const filas = (ingreso.lotes || []).map((l) => ({
    codigo: l.producto?.codigo || '—',
    producto: `${l.producto?.nombre || ''} ${l.producto?.concentracion || ''}`.trim(),
    lote: l.codigoLote,
    vencimiento: fmtFecha(l.fechaVencimiento),
    cantidad: String(l.cantidadInicial),
    precio: fmtNum(l.precioUnitario, 4),
    importe: fmtNum(l.importeTotal, 2),
  }));

  y = dibujarTablaPdf(ctx, columnas, filas, y);
  y -= 10;

  ctx.actual.page.drawText(`TOTAL GENERAL: Bs. ${fmtNum(total, 2)}`, {
    x: 36,
    y,
    size: 9.5,
    font: ctx.fontBold,
    color: COLOR_OSCURO,
  });
  y -= 13;
  ctx.actual.page.drawText(limpiarTextoPdf(`SON: ${literal}`, 115), {
    x: 36,
    y,
    size: 8.5,
    font: ctx.fontBold,
    color: COLOR_TEAL,
  });
  if (ingreso.observacion) {
    y -= 14;
    ctx.actual.page.drawText(limpiarTextoPdf(`Observación: ${ingreso.observacion}`, 115), {
      x: 36,
      y,
      size: 7.5,
      font: ctx.font,
      color: COLOR_GRIS,
    });
  }

  return Buffer.from(await ctx.pdfDoc.save());
}

async function generarPdfNotaSalida(salida) {
  const ctx = await crearDocumentoPdf({
    titulo: `NOTA DE SALIDA N.º ${salida.numeroSalida}${salida.tipoSalida === 'EGRESO_REEMBOLSO' ? ' (EGRESO REEMBOLSO)' : ''}`,
    subtitulo: `Almacén origen: ${salida.almacenOrigen} | Fecha: ${fmtFecha(salida.fechaSalida)} | Destino: ${salida.unidadDestino?.nombre || '—'}`,
  });
  ctx.actual = ctx.nuevaPagina();
  const { page } = ctx.actual;
  let y = ctx.actual.y;

  const meta = [
    `N.º Pedido: ${salida.numeroPedido || '—'}   |   Solicitado por: ${salida.solicitadoPor || '—'}`,
    `Entregado a: ${salida.entregadoA || '—'}   |   Estado: ${salida.estado}`,
  ];
  for (const linea of meta) {
    page.drawText(limpiarTextoPdf(linea, 110), { x: 36, y, size: 8, font: ctx.font, color: COLOR_OSCURO });
    y -= 12;
  }
  y -= 4;

  const columnas = [
    { clave: 'codigo', titulo: 'Código', ancho: 60, maxLen: 12 },
    { clave: 'producto', titulo: 'Producto', ancho: 195, maxLen: 42 },
    { clave: 'lote', titulo: 'Lote', ancho: 80, maxLen: 16 },
    { clave: 'cantidad', titulo: 'Cant.', ancho: 50, maxLen: 10 },
    { clave: 'precio', titulo: 'P. Unit.', ancho: 70, maxLen: 14 },
    { clave: 'importe', titulo: 'Importe Bs.', ancho: 85, maxLen: 14 },
  ];

  let total = 0;
  const filas = (salida.detalles || []).map((d) => {
    const precio = d.precioUnitarioReembolso != null ? Number(d.precioUnitarioReembolso) : Number(d.lote?.precioUnitario || 0);
    const importe = Number(d.cantidad) * precio;
    total += importe;
    return {
      codigo: d.lote?.producto?.codigo || '—',
      producto: `${d.lote?.producto?.nombre || ''} ${d.lote?.producto?.concentracion || ''}`.trim(),
      lote: d.lote?.codigoLote || '—',
      cantidad: String(d.cantidad),
      precio: fmtNum(precio, 4),
      importe: fmtNum(importe, 2),
    };
  });

  y = dibujarTablaPdf(ctx, columnas, filas, y);
  y -= 10;
  ctx.actual.page.drawText(`TOTAL DESPACHADO: Bs. ${fmtNum(total, 2)}`, {
    x: 36,
    y,
    size: 9.5,
    font: ctx.fontBold,
    color: COLOR_OSCURO,
  });

  return Buffer.from(await ctx.pdfDoc.save());
}

async function generarPdfInventario(items) {
  const ctx = await crearDocumentoPdf({
    titulo: 'INVENTARIO CONSOLIDADO DE ALMACEN DE MEDICAMENTOS',
    subtitulo: `Generado: ${fmtFecha(new Date())} | Total productos: ${items.length}`,
    horizontal: true,
  });
  ctx.actual = ctx.nuevaPagina();

  const columnas = [
    { clave: 'codigo', titulo: 'Código', ancho: 65, maxLen: 12 },
    { clave: 'nombre', titulo: 'Producto', ancho: 220, maxLen: 45 },
    { clave: 'forma', titulo: 'Forma', ancho: 85, maxLen: 18 },
    { clave: 'grupo', titulo: 'Grupo', ancho: 135, maxLen: 26 },
    { clave: 'stock', titulo: 'Stock', ancho: 55, maxLen: 10 },
    { clave: 'vencimiento', titulo: 'Próx. Venc.', ancho: 75, maxLen: 12 },
    { clave: 'estado', titulo: 'Estado', ancho: 85, maxLen: 14 },
  ];

  const filas = items.map((p) => ({
    codigo: p.codigo,
    nombre: `${p.nombre} ${p.concentracion || ''}`.trim(),
    forma: p.formaFarmaceutica || '—',
    grupo: p.grupoProducto || '—',
    stock: String(p.stockTotal),
    vencimiento: p.proximoVencimiento || '—',
    estado: p.estadoStock,
  }));

  dibujarTablaPdf(ctx, columnas, filas, ctx.actual.y);
  return Buffer.from(await ctx.pdfDoc.save());
}

async function generarPdfKardex(movimientos) {
  const ctx = await crearDocumentoPdf({
    titulo: 'KARDEX CRONOLOGICO DE MOVIMIENTOS',
    subtitulo: `Generado: ${fmtFecha(new Date())} | Registros: ${movimientos.length}`,
    horizontal: true,
  });
  ctx.actual = ctx.nuevaPagina();

  const columnas = [
    { clave: 'fecha', titulo: 'Fecha', ancho: 65, maxLen: 10 },
    { clave: 'tipo', titulo: 'Tipo', ancho: 92, maxLen: 18 },
    { clave: 'referencia', titulo: 'Referencia', ancho: 85, maxLen: 16 },
    { clave: 'codigo', titulo: 'Código', ancho: 60, maxLen: 12 },
    { clave: 'producto', titulo: 'Producto', ancho: 165, maxLen: 34 },
    { clave: 'procedencia', titulo: 'Prov./Destino', ancho: 110, maxLen: 22 },
    { clave: 'cantidad', titulo: 'Cant.', ancho: 48, maxLen: 10 },
    { clave: 'total', titulo: 'Total Bs.', ancho: 95, maxLen: 14 },
  ];

  const filas = movimientos.map((m) => ({
    fecha: fmtFecha(m.fecha),
    tipo: m.tipo,
    referencia: m.referencia || '—',
    codigo: m.codigo || '—',
    producto: m.producto || '—',
    procedencia: m.procedencia || '—',
    cantidad: String(m.cantidad),
    total: fmtNum(m.total, 2),
  }));

  dibujarTablaPdf(ctx, columnas, filas, ctx.actual.y);
  return Buffer.from(await ctx.pdfDoc.save());
}

async function generarPdfCierreMensual(cierre) {
  const ctx = await crearDocumentoPdf({
    titulo: `CIERRE MENSUAL DE ALMACEN — PERIODO ${fmtFecha(cierre.periodo).slice(0, 7)}`,
    subtitulo: `Almacén: ${cierre.almacen} | Estado: ${cierre.estado} | Ítems: ${cierre.totalItems} | Saldo Mes: Bs. ${fmtNum(cierre.importeSaldoMes, 2)}`,
    horizontal: true,
  });
  ctx.actual = ctx.nuevaPagina();

  const columnas = [
    { clave: 'codigo', titulo: 'Código', ancho: 60, maxLen: 12 },
    { clave: 'descripcion', titulo: 'Descripción', ancho: 185, maxLen: 38 },
    { clave: 'saCant', titulo: 'S.Ant.C', ancho: 55, maxLen: 10 },
    { clave: 'saImp', titulo: 'S.Ant.Bs', ancho: 70, maxLen: 12 },
    { clave: 'ingCant', titulo: 'Ing.C', ancho: 55, maxLen: 10 },
    { clave: 'ingImp', titulo: 'Ing.Bs', ancho: 70, maxLen: 12 },
    { clave: 'egrCant', titulo: 'Egr.C', ancho: 55, maxLen: 10 },
    { clave: 'egrImp', titulo: 'Egr.Bs', ancho: 70, maxLen: 12 },
    { clave: 'smImp', titulo: 'Saldo Bs', ancho: 100, maxLen: 14 },
  ];

  const filas = (cierre.detalles || []).map((d) => ({
    codigo: d.codigo || '—',
    descripcion: d.descripcion,
    saCant: fmtNum(d.saldoAnteriorCantidad, 0),
    saImp: fmtNum(d.saldoAnteriorImporte, 2),
    ingCant: fmtNum(d.totalIngresosCantidad, 0),
    ingImp: fmtNum(d.totalIngresosImporte, 2),
    egrCant: fmtNum(d.egresoCantidad, 0),
    egrImp: fmtNum(d.egresoImporte, 2),
    smImp: fmtNum(d.saldoMesImporte, 2),
  }));

  dibujarTablaPdf(ctx, columnas, filas, ctx.actual.y);
  return Buffer.from(await ctx.pdfDoc.save());
}

// ── Excels Específicos (ExcelJS) ─────────────────────────────────────────────

function estilizarCabeceraExcel(row) {
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  row.alignment = { vertical: 'middle', horizontal: 'center' };
}

async function generarExcelNotaIngreso(ingreso) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Nota de Ingreso');
  ws.addRow([`NOTA DE INGRESO ${ingreso.numeroNota}`, `Almacén: ${ingreso.almacen}`, `Fecha: ${fmtFecha(ingreso.fechaIngreso)}`]);
  ws.addRow([`Proveedor: ${ingreso.proveedor?.nombre || '—'}`, `Factura: ${ingreso.numeroFactura || '—'}`, `Remisión: ${ingreso.numeroRemision || '—'}`]);
  ws.addRow([]);

  const header = ws.addRow(['Código', 'Producto', 'Lote', 'Vencimiento', 'Cantidad', 'Precio Unitario', 'Importe Total (Bs.)']);
  estilizarCabeceraExcel(header);

  let total = 0;
  for (const l of ingreso.lotes || []) {
    const imp = Number(l.importeTotal || 0);
    total += imp;
    ws.addRow([
      l.producto?.codigo || '',
      `${l.producto?.nombre || ''} ${l.producto?.concentracion || ''}`.trim(),
      l.codigoLote,
      fmtFecha(l.fechaVencimiento),
      Number(l.cantidadInicial),
      Number(l.precioUnitario),
      imp,
    ]);
  }
  ws.addRow([]);
  ws.addRow(['TOTAL', '', '', '', '', '', Number(total.toFixed(2))]).font = { bold: true };
  ws.addRow(['SON:', montoEnLetras(total)]).font = { bold: true };

  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function generarExcelNotaSalida(salida) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Nota de Salida');
  ws.addRow([`NOTA DE SALIDA N.º ${salida.numeroSalida}`, `Fecha: ${fmtFecha(salida.fechaSalida)}`, `Destino: ${salida.unidadDestino?.nombre || '—'}`]);
  ws.addRow([`Solicitado por: ${salida.solicitadoPor}`, `Entregado a: ${salida.entregadoA || '—'}`, `N.º Pedido: ${salida.numeroPedido || '—'}`]);
  ws.addRow([]);

  const header = ws.addRow(['Código', 'Producto', 'Lote', 'Cantidad', 'Precio Unitario', 'Importe (Bs.)']);
  estilizarCabeceraExcel(header);

  let total = 0;
  for (const d of salida.detalles || []) {
    const pu = d.precioUnitarioReembolso != null ? Number(d.precioUnitarioReembolso) : Number(d.lote?.precioUnitario || 0);
    const imp = Number((Number(d.cantidad) * pu).toFixed(2));
    total += imp;
    ws.addRow([
      d.lote?.producto?.codigo || '',
      `${d.lote?.producto?.nombre || ''} ${d.lote?.producto?.concentracion || ''}`.trim(),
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

  // Hoja 1: Tabla A (Cuenta 121 Financiera)
  const wsA = wb.addWorksheet('Tabla A - Cuenta 121');
  wsA.addRow([`RESUMEN MENSUAL CUENTA 121 — ${resumen.meta.mesNombre} ${resumen.meta.anio}`, `Almacén: ${resumen.meta.almacen}`, `Estado: ${resumen.meta.estado}`]);
  wsA.addRow([]);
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

  // Hoja 2: Tabla B (Balance Físico-Valorado)
  const wsB = wb.addWorksheet('Tabla B - Físico Valorado');
  wsB.addRow([`BALANCE FISICO-VALORADO — ${resumen.meta.mesNombre} ${resumen.meta.anio}`]);
  wsB.addRow([]);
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
  ws.addRow([`CIERRE MENSUAL ${fmtFecha(cierre.periodo).slice(0, 7)}`, `Almacén: ${cierre.almacen}`, `Estado: ${cierre.estado}`]);
  ws.addRow([]);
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
