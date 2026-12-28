const ExcelJS = require('exceljs');
const { jsPDF } = require('jspdf');
const c = require('./comun');
const { productosDeGestion, mapProducto, enMinimo, rango } = require('./inventario.service');
const { prisma, num, dia, texto } = c;

const TIPOS = {
  inventario: 'Inventario de la gestión',
  'resumen-gestion': 'Resumen por Familia/Partida',
  kardex: 'Kardex físico valorado',
  'resumen-departamento': 'Entregas por destino y producto',
  entradas: 'Entradas',
  salidas: 'Salidas',
  'sin-movimiento': 'Productos sin movimiento',
  'existencias-bajas': 'Productos en mínimo o por debajo',
  valoracion: 'Valoración económica',
};

const columna = (titulo, tipo = 'texto', total = false) => ({ titulo, tipo, total });
const cantidad = (titulo, total = false) => columna(titulo, 'cantidad', total);
const dinero = (titulo, total = false) => columna(titulo, 'dinero', total);
const CODIGO = columna('Código');
const PRODUCTO = columna('Producto');
const UNIDAD = columna('Unidad');
const PARTIDA = columna('Familia/Partida');

/** Suma decimal: evita arrastrar los errores de los números binarios. */
const sumar = (valores) => valores.reduce((s, v) => s.plus(v || 0), c.CERO).toNumber();

function agrupar(filas, clave) {
  const grupos = new Map();
  for (const f of filas) grupos.set(clave(f), [...(grupos.get(clave(f)) ?? []), f]);
  return [...grupos].sort(([a], [b]) => a.localeCompare(b));
}

const movimientosDe = (gestion, where, orderBy) => prisma.alpMovimiento.findMany({ where: { gestion, ...where }, orderBy, include: { producto: true } });

function filtroMovimientos(f, tipo) {
  const fechas = rango(f.desde, f.hasta);
  return {
    tipo, ...(fechas ? { fecha: fechas } : {}), ...(f.destino ? { destino: { contains: f.destino, mode: 'insensitive' } } : {}),
    ...(f.partida ? { producto: { is: { partida: f.partida } } } : {}),
  };
}

const enGestion = async (gestion, partida) => (await productosDeGestion(gestion, { existencias: { some: { gestion } }, ...(partida ? { partida } : {}) }))
  .map((p) => ({ ...mapProducto(p), saldo_inicial_bs: num(p.existencias[0].saldoInicialBs) }));

async function deMovimientos(gestion, f, tipo) {
  const filas = await movimientosDe(gestion, filtroMovimientos(f, tipo), [{ fecha: 'desc' }, { id: 'desc' }]);
  return {
    columnas: [columna('Fecha'), CODIGO, PRODUCTO, cantidad('Cantidad', true), UNIDAD, cantidad('Saldo anterior'), cantidad('Saldo nuevo'),
      columna('Referencia'), columna('Destino'), columna('Proveedor'), columna('Observación')],
    filas: filas.map((m) => [dia(m.fecha), m.producto.codigo, m.producto.nombre, num(m.cantidad), m.producto.unidad, num(m.saldoAnterior), num(m.saldoNuevo),
      m.referencia, m.destino, m.proveedor, m.observacion]),
  };
}

async function kardexValorado(gestion, f) {
  rango(f.desde, f.hasta);
  const plano = c.normalizar(f.codigo);
  const productos = (await enGestion(gestion, f.partida)).filter((p) => !plano || c.normalizar(p.codigo) === plano)
    .sort((a, b) => a.codigo.localeCompare(b.codigo));
  const movimientos = agrupar(await movimientosDe(gestion, { productoId: { in: productos.map((p) => p.id) } }, [{ fecha: 'asc' }, { id: 'asc' }]), (m) => String(m.productoId));
  const porProducto = new Map(movimientos);
  const filas = [];
  const finales = [];
  for (const p of productos) {
    const valorar = (n) => sumar([c.Prisma.Decimal.mul(n, p.precio)]);
    let rotulo = 'Saldo inicial';
    let saldo = p.saldo_inicial;
    let saldoBs = p.saldo_inicial_bs;
    const propias = [];
    for (const m of porProducto.get(String(p.id)) ?? []) {
      const fecha = dia(m.fecha);
      if (f.desde && fecha < f.desde) {
        saldo = num(m.saldoNuevo); saldoBs = valorar(saldo); rotulo = `Saldo al ${f.desde} (anterior)`;
        continue;
      }
      if (f.hasta && fecha > f.hasta) continue;
      const entra = m.tipo === 'entrada' ? num(m.cantidad) : 0;
      const sale = m.tipo === 'salida' ? num(m.cantidad) : 0;
      propias.push([p.codigo, p.nombre, p.unidad, fecha, sale ? m.referencia : '', entra ? m.referencia : '', m.proveedor || m.destino || m.observacion,
        p.precio, entra, sale, num(m.saldoNuevo), valorar(entra), valorar(sale), valorar(m.saldoNuevo)]);
    }
    filas.push([p.codigo, p.nombre, p.unidad, rotulo, 'INVENTARIO INICIAL', 'INVENTARIO INICIAL', 'Saldo al cierre anterior', p.precio, 0, 0, saldo, 0, 0, saldoBs], ...propias);
    finales.push(filas[filas.length - 1]);
  }
  const total = filas.length ? ['TOTAL', '', '', '', '', '', '', '', ...[8, 9].map((i) => sumar(filas.map((x) => x[i]))),
    // El saldo es acumulado: el total suma el último saldo de cada producto.
    sumar(finales.map((x) => x[10])), ...[11, 12].map((i) => sumar(filas.map((x) => x[i]))), sumar(finales.map((x) => x[13]))] : null;
  return {
    columnas: [CODIGO, PRODUCTO, UNIDAD, columna('Fecha'), columna('N.º entrega'), columna('N.º ingreso'), columna('Unidad o repartición / proveedor'),
      dinero('Precio unitario'), cantidad('Entrada'), cantidad('Salida'), cantidad('Saldo'), dinero('Entrada (Bs)'), dinero('Salida (Bs)'), dinero('Saldo (Bs)')],
    filas, total,
  };
}

const GENERADORES = {
  inventario: async (g, f) => ({
    columnas: [CODIGO, PRODUCTO, UNIDAD, PARTIDA, dinero('Precio unitario'), cantidad('Existencia', true), dinero('Valor (Bs)', true)],
    filas: (await enGestion(g, f.partida)).map((p) => [p.codigo, p.nombre, p.unidad, p.partida, p.precio, p.existencia, p.valor]),
  }),
  entradas: (g, f) => deMovimientos(g, f, 'entrada'),
  salidas: (g, f) => deMovimientos(g, f, 'salida'),
  'resumen-departamento': async (g, f) => {
    const salidas = await movimientosDe(g, filtroMovimientos({ ...f, partida: '' }, 'salida'), { id: 'asc' });
    return {
      columnas: [columna('Destino'), CODIGO, PRODUCTO, UNIDAD, cantidad('Número de entregas', true), cantidad('Cantidad entregada', true)],
      filas: agrupar(salidas, (m) => `${m.destino || 'Sin especificar'}\u0000${m.producto.nombre}\u0000${m.productoId}`)
        .map(([, ms]) => [ms[0].destino || 'Sin especificar', ms[0].producto.codigo, ms[0].producto.nombre, ms[0].producto.unidad, ms.length, sumar(ms.map((m) => m.cantidad))]),
    };
  },
  'sin-movimiento': async (g) => {
    const conMovimiento = new Set((await prisma.alpMovimiento.findMany({ where: { gestion: g }, distinct: ['productoId'], select: { productoId: true } })).map((m) => m.productoId));
    return {
      columnas: [CODIGO, PRODUCTO, UNIDAD, cantidad('Existencia', true), PARTIDA],
      filas: (await enGestion(g)).filter((p) => !conMovimiento.has(p.id)).map((p) => [p.codigo, p.nombre, p.unidad, p.existencia, p.partida]),
    };
  },
  'existencias-bajas': async (g) => ({
    columnas: [CODIGO, PRODUCTO, UNIDAD, cantidad('Existencia', true), cantidad('Stock mínimo'), PARTIDA],
    filas: (await enGestion(g)).filter(enMinimo).map((p) => [p.codigo, p.nombre, p.unidad, p.existencia, p.stock_minimo, p.partida]),
  }),
  valoracion: async (g, f) => ({
    columnas: [PARTIDA, cantidad('Productos', true), cantidad('Unidades', true), dinero('Valor total (Bs)', true)],
    filas: agrupar(await enGestion(g, f.partida), (p) => p.partida).map(([partida, ps]) => [partida, ps.length, sumar(ps.map((p) => p.existencia)), sumar(ps.map((p) => p.valor))]),
  }),
  'resumen-gestion': async (g) => {
    const [productos, sumas] = await Promise.all([
      enGestion(g), prisma.alpMovimiento.groupBy({ by: ['productoId', 'tipo'], where: { gestion: g }, _sum: { cantidad: true } }),
    ]);
    const movido = (ps, tipo) => { const ids = new Set(ps.map((p) => p.id)); return sumar(sumas.filter((s) => s.tipo === tipo && ids.has(s.productoId)).map((s) => s._sum.cantidad)); };
    return {
      columnas: [PARTIDA, cantidad('Productos', true), cantidad('Cantidad inicial', true), dinero('Saldo inicial (Bs)', true), cantidad('Entradas', true),
        cantidad('Salidas', true), cantidad('Cantidad final', true), dinero('Saldo final (Bs)', true)],
      filas: agrupar(productos, (p) => p.partida).map(([partida, ps]) => [partida, ps.length, sumar(ps.map((p) => p.saldo_inicial)), sumar(ps.map((p) => p.saldo_inicial_bs)),
        movido(ps, 'entrada'), movido(ps, 'salida'), sumar(ps.map((p) => p.existencia)), sumar(ps.map((p) => p.valor))]),
    };
  },
  kardex: kardexValorado,
};

async function generar(anio, filtros = {}) {
  const tipo = Object.hasOwn(TIPOS, filtros.tipo ?? '') ? filtros.tipo : 'inventario';
  const gestion = await c.resolverGestion(anio);
  const limpios = Object.fromEntries(['desde', 'hasta', 'partida', 'codigo', 'destino'].map((k) => [k, texto(filtros[k], 120)]));
  for (const k of ['desde', 'hasta']) if (limpios[k]) c.leerFecha(limpios[k], 'Revisa las fechas del reporte.');
  const { columnas, filas, total } = await GENERADORES[tipo](gestion, limpios);
  return {
    tipo, titulo: TIPOS[tipo], gestion, columnas: columnas.map(({ titulo, tipo: t }) => ({ titulo, tipo: t })), filas,
    total: total !== undefined ? total : filas.length ? columnas.map((col, i) => (i === 0 ? 'TOTAL' : col.total ? sumar(filas.map((f) => f[i])) : '')) : null,
  };
}

const FORMATOS = {
  dinero: new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
  cantidad: new Intl.NumberFormat('es-BO', { maximumFractionDigits: 3 }),
};
const mostrar = (valor, tipo) => (typeof valor === 'number' ? (FORMATOS[tipo] ?? FORMATOS.cantidad).format(valor) : String(valor ?? ''));

async function aExcel(reporte) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Reporte', { views: [{ state: 'frozen', ySplit: 2 }] });
  hoja.addRow([`${reporte.titulo} · Gestión ${reporte.gestion}`]).font = { bold: true, size: 14 };
  const cabecera = hoja.addRow(reporte.columnas.map((x) => x.titulo));
  cabecera.eachCell((celda) => {
    celda.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBC5700' } };
  });
  hoja.addRows(reporte.filas);
  if (reporte.total) hoja.addRow(reporte.total).font = { bold: true };
  hoja.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2 + reporte.filas.length, column: reporte.columnas.length } };
  reporte.columnas.forEach((x, i) => {
    const largo = Math.max(x.titulo.length, ...reporte.filas.map((f) => mostrar(f[i], x.tipo).length));
    hoja.getColumn(i + 1).width = Math.min(Math.max(largo + 2, 12), 36);
    if (x.tipo !== 'texto') hoja.getColumn(i + 1).numFmt = x.tipo === 'dinero' ? '#,##0.00' : '#,##0.###';
  });
  return Buffer.from(await libro.xlsx.writeBuffer());
}

function aPdf(reporte) {
  const doc = new jsPDF({ unit: 'mm', format: 'letter', orientation: 'landscape' });
  const margen = 10;
  const ancho = doc.internal.pageSize.getWidth() - margen * 2;
  const limite = doc.internal.pageSize.getHeight() - 14;
  const tamano = reporte.columnas.length > 10 ? 6.5 : 8;
  const alto = tamano * 0.42;
  doc.setFont('helvetica', 'bold').setFontSize(tamano);
  const todas = [...reporte.filas, ...(reporte.total ? [reporte.total] : [])];
  // Ancho según el contenido, con tope para que los textos largos se partan en varias líneas.
  const pesos = reporte.columnas.map((x, i) => {
    const palabra = Math.max(...x.titulo.split(' ').map((p) => doc.getTextWidth(p)));
    return Math.max(palabra, Math.min(38, ...[Math.max(0, ...todas.map((f) => doc.getTextWidth(mostrar(f[i], x.tipo))))])) + 3;
  });
  const suma = pesos.reduce((a, b) => a + b, 0);
  const anchos = pesos.map((p) => (p * ancho) / suma);
  let y = 0;
  const fila = (valores, estilo) => {
    doc.setFont('helvetica', estilo === 'normal' ? 'normal' : 'bold').setFontSize(tamano);
    const lineas = valores.map((v, i) => doc.splitTextToSize(estilo === 'cabecera' ? v : mostrar(v, reporte.columnas[i].tipo), anchos[i] - 2));
    const h = Math.max(...lineas.map((l) => l.length)) * alto + 2.4;
    if (y + h > limite && estilo !== 'cabecera') { doc.addPage(); y = 12; fila(reporte.columnas.map((x) => x.titulo), 'cabecera'); fila(valores, estilo); return; }
    let x = margen;
    const fondo = { cabecera: [188, 87, 0], total: [255, 242, 227], normal: [255, 255, 255] }[estilo];
    const tinta = estilo === 'cabecera' ? [255, 255, 255] : [35, 28, 22];
    doc.setDrawColor(210, 202, 192).setLineWidth(0.15);
    lineas.forEach((l, i) => {
      // En PDF el texto y el relleno comparten color: se fija antes de cada uno.
      doc.setFillColor(...fondo).rect(x, y, anchos[i], h, 'FD').setTextColor(...tinta);
      const derecha = reporte.columnas[i].tipo !== 'texto';
      doc.setFont('helvetica', estilo === 'normal' ? 'normal' : 'bold').text(l, derecha ? x + anchos[i] - 1 : x + 1, y + alto + 0.6, { align: derecha ? 'right' : 'left', lineHeightFactor: 1.18 });
      x += anchos[i];
    });
    y += h;
  };
  doc.setFontSize(9).setTextColor(90).setFont('helvetica', 'normal').text('Caja de Salud de Caminos y R.A.', margen, 12);
  doc.setFontSize(14).setTextColor(35, 28, 22).setFont('helvetica', 'bold').text(reporte.titulo, margen, 19);
  doc.setFontSize(9).setFont('helvetica', 'normal').text(`Gestión ${reporte.gestion} · Emitido el ${c.hoyTexto().split('-').reverse().join('/')}`, margen, 24);
  y = 28;
  fila(reporte.columnas.map((x) => x.titulo), 'cabecera');
  reporte.filas.forEach((f) => fila(f, 'normal'));
  if (reporte.total) fila(reporte.total, 'total');
  else doc.setTextColor(90).setFont('helvetica', 'normal').text('Sin resultados para este reporte.', margen, y + 6);
  const paginas = doc.getNumberOfPages();
  for (let p = 1; p <= paginas; p += 1) {
    doc.setPage(p).setFont('helvetica', 'normal').setFontSize(8).setTextColor(110).text(`Página ${p} de ${paginas}`, margen + ancho, limite + 7, { align: 'right' });
  }
  return Buffer.from(doc.output('arraybuffer'));
}

module.exports = { TIPOS, generar, aExcel, aPdf };
