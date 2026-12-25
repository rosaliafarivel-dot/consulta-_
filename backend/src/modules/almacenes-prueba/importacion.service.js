const ExcelJS = require('exceljs');
const XLSX = require('xlsx');
const c = require('./comun');
const { abrirLibro } = require('./formato-solicitud');
const { altaProducto } = require('./inventario.service');
const { prisma } = c;

const MAXIMO_FILAS = 5000;
const COLUMNAS = {
  codigo: ['codigo', 'codigoproducto', 'codigodeproducto', 'codigodelproducto', 'codproducto', 'clave', 'sku'],
  nombre: ['nombre', 'nombreproducto', 'producto', 'descripcion', 'descripciondelproducto', 'articulo', 'insumo'],
  unidad: ['unidad', 'unidadmedida', 'unidaddemedida', 'um', 'presentacion'],
  partida: ['familiapartida', 'partida', 'partidapresupuestaria', 'partidapresupuestal', 'numerodepartida', 'familia', 'familiaproducto', 'grupofamilia', 'categoria', 'rubro'],
  precio: ['precio', 'preciounitario', 'costounitario', 'costo'],
  saldo_inicial: ['saldoinicial', 'inventarioinicial', 'existenciainicial'],
  existencia: ['existencia', 'existenciafinal', 'existenciaactual', 'stock', 'cantidad', 'inventario', 'saldofinal'],
};
const ETIQUETAS = { codigo: 'código', nombre: 'nombre', unidad: 'unidad', partida: 'Familia/Partida', existencia: 'existencia' };
const LIMITES = { codigo: 80, nombre: 180, unidad: 40, partida: 80 };

/** Lee la primera hoja y valida cada fila contra el archivo y contra los códigos ya registrados. */
function analizar(contenido, codigosExistentes) {
  const libro = abrirLibro(contenido, MAXIMO_FILAS + 2);
  const filas = XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]] ?? {}, { header: 1, raw: true, defval: null, blankrows: true });
  if (!filas.length) throw c.invalido('El archivo Excel está vacío.');
  if (filas.length > MAXIMO_FILAS + 1) throw c.invalido(`El archivo supera las ${MAXIMO_FILAS} filas. Divídelo en partes.`);
  const encabezado = new Map(filas[0].map((v, i) => [c.normalizar(v), i]).filter(([k]) => k));
  const indices = Object.fromEntries(Object.entries(COLUMNAS).map(([campo, alias]) => [campo, encabezado.get(alias.find((a) => encabezado.has(a)))]));
  const faltan = Object.keys(ETIQUETAS).filter((campo) => indices[campo] === undefined);
  if (faltan.length) throw c.invalido(`Faltan columnas requeridas: ${faltan.map((f) => ETIQUETAS[f]).join(', ')}.`);

  const existentes = new Set(codigosExistentes.map((x) => x.toLowerCase()));
  const vistos = new Set();
  const items = [];
  filas.slice(1).forEach((fila, i) => {
    if (!fila.some((v) => String(v ?? '').trim())) return;
    const valor = (campo) => (indices[campo] === undefined ? null : fila[indices[campo]]);
    const item = { linea: i + 2, precio: 0, saldo_inicial: 0, existencia: 0 };
    const problemas = [];
    for (const campo of Object.keys(LIMITES)) {
      item[campo] = String(valor(campo) ?? '').trim();
      if (!item[campo]) problemas.push(`falta ${ETIQUETAS[campo]}`);
      else if (item[campo].length > LIMITES[campo]) problemas.push(`${ETIQUETAS[campo]} supera ${LIMITES[campo]} caracteres`);
    }
    const clave = item.codigo.toLowerCase();
    if (clave && vistos.has(clave)) problemas.push('código duplicado en el archivo');
    vistos.add(clave);
    try {
      item.existencia = c.leerNumero(valor('existencia'), 'La existencia').toNumber();
      item.saldo_inicial = valor('saldo_inicial') === null ? item.existencia : c.leerNumero(valor('saldo_inicial'), 'El saldo inicial').toNumber();
      item.precio = c.leerNumero(valor('precio') ?? 0, 'El precio', 2).toNumber();
    } catch (err) { problemas.push(err.message); }
    if (item.existencia > 0 || item.saldo_inicial > 0) problemas.push('Registra las existencias con un movimiento de entrada, lote y fecha de vencimiento');
    else if (existentes.has(clave)) problemas.push('el código ya existe en el inventario');
    items.push({ ...item, error: problemas.join('; ') });
  });
  if (!items.length) throw c.invalido('El archivo no contiene filas de productos.');
  return items;
}

const codigosActuales = async (db) => (await db.alpProducto.findMany({ select: { codigo: true } })).map((p) => p.codigo);

async function previsualizar(contenido) {
  const items = analizar(contenido, await codigosActuales(prisma));
  return { total: items.length, con_error: items.filter((i) => i.error).length, filas: items.slice(0, 100) };
}

async function aplicar(anio, contenido, usuario) {
  const gestion = await c.resolverGestion(anio);
  return prisma.$transaction(async (tx) => {
    await c.exigirGestionAbierta(tx, gestion);
    const validos = analizar(contenido, await codigosActuales(tx)).filter((i) => !i.error);
    if (!validos.length) throw c.invalido('No hay filas válidas nuevas para importar.');
    for (const { codigo, nombre, unidad, partida, precio } of validos) {
      await altaProducto(tx, { codigo, nombre, unidad, partida, familia: partida, precio }, gestion);
    }
    await c.auditar(tx, usuario, 'importacion', `Importó ${validos.length} productos en la gestión ${gestion}.`);
    return { importados: validos.length };
  }, { maxWait: 10000, timeout: 180000 });
}

async function plantilla() {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Productos', { views: [{ state: 'frozen', ySplit: 1 }] });
  hoja.columns = [['codigo', 18], ['nombre', 42], ['unidad', 18], ['Familia/Partida', 24], ['precio', 16], ['saldo_inicial', 18], ['existencia', 18]]
    .map(([header, width]) => ({ header, width }));
  hoja.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBC5700' } };
  hoja.autoFilter = 'A1:G1';
  const ayuda = libro.addWorksheet('Instrucciones');
  ayuda.columns = [{ width: 105 }];
  ayuda.addRows([
    ['Formato de importación de productos'], ['Una fila por producto. No cambies los encabezados de la hoja Productos.'],
    ['Obligatorios: codigo, nombre, unidad, Familia/Partida y existencia.'], ['Opcional: precio unitario. Importa el catálogo con existencia y saldo_inicial en cero.'],
    ['Registra cada entrada desde Movimientos con número de lote y fecha de vencimiento.'],
    ['La importación muestra una vista previa y omite códigos repetidos o filas inválidas.'],
  ]);
  return Buffer.from(await libro.xlsx.writeBuffer());
}

module.exports = { MAXIMO_FILAS, analizar, previsualizar, aplicar, plantilla };
