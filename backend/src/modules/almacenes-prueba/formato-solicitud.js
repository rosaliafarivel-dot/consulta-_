/**
 * Formato oficial F-ALM-02-A «Pedido de materiales y suministros en general».
 * assets/nota_solicitud_material.xlsx es la plantilla .xls de la Caja convertida a .xlsx y vaciada.
 */
const path = require('path');
const ExcelJS = require('exceljs');
const XLSX = require('xlsx');
const qrcode = require('qrcode-generator');
const c = require('./comun');

const PLANTILLA = path.join(__dirname, 'assets', 'nota_solicitud_material.xlsx');
const HOJA = 'PEDIDOS MATERIALES';
const PRIMERA_FILA = 15;
const MAXIMO_ITEMS = 32;
const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const fechaLatina = (fecha) => c.dia(fecha).split('-').reverse().join('/');

function imagenQr(libro, contenido) {
  const qr = qrcode(0, 'M');
  qr.addData(Buffer.from(contenido, 'utf8').toString('latin1'));
  qr.make();
  return libro.addImage({ base64: qr.createDataURL(4, 16), extension: 'gif' });
}

/** items: { codigo, nombre, unidad, partida, cantidad, cantidad_entregada?, observacion } */
async function generar({ referencia, area, solicitante, fecha, items }) {
  const libro = new ExcelJS.Workbook();
  await libro.xlsx.readFile(PLANTILLA);
  const hoja = libro.getWorksheet(HOJA);
  Object.assign(hoja.pageSetup, { fitToPage: true, fitToWidth: 1, fitToHeight: 1 });
  hoja.getCell('D9').value = area;
  hoja.getCell('D10').value = solicitante;
  hoja.getCell('D11').value = fechaLatina(fecha);
  hoja.getCell('H7').value = referencia;
  items.forEach((item, i) => {
    const fila = hoja.getRow(PRIMERA_FILA + i);
    fila.getCell(2).value = item.cantidad;
    fila.getCell(3).value = item.unidad;
    fila.getCell(4).value = item.nombre;
    if (item.cantidad_entregada !== null && item.cantidad_entregada !== undefined) fila.getCell(5).value = item.cantidad_entregada;
    fila.getCell(6).value = item.partida;
    fila.getCell(7).value = item.codigo;
    fila.getCell(8).value = item.observacion || null;
  });
  hoja.addImage(imagenQr(libro, referencia), { tl: { col: 6.05, row: 0.1 }, ext: { width: 74, height: 74 } });

  const resumen = libro.addWorksheet('QR SOLICITUD', { pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  resumen.columns = [{ width: 20 }, { width: 42 }, { width: 12 }, { width: 16 }];
  resumen.addRows([
    ['CÓDIGO QR DE LA SOLICITUD'], ['Escanea el código para leer el resumen de los datos enviados.'], [],
    ['Referencia', referencia], ['Unidad solicitante', area], ['Solicitante', solicitante], ['Fecha', fechaLatina(fecha)], [],
    ['Código', 'Producto', 'Cantidad', 'Unidad'], ...items.map((i) => [i.codigo, i.nombre, i.cantidad, i.unidad]),
  ]);
  [1, 9].forEach((n) => { resumen.getRow(n).font = { bold: true }; });
  const detalle = `${referencia}|${c.dia(fecha)}|${area}|${solicitante}|${items.map((i) => `${i.codigo}:${i.cantidad}`).join(',')}`;
  resumen.addImage(imagenQr(libro, Buffer.byteLength(detalle) <= 2200 ? detalle : referencia), { tl: { col: 5, row: 2 }, ext: { width: 220, height: 220 } });
  return Buffer.from(await libro.xlsx.writeBuffer());
}

/** Lee un .xls o .xlsx con cuidado: solo la primera hoja útil y sin fórmulas ni macros. */
function abrirLibro(contenido, filas) {
  const esXls = contenido?.subarray(0, 8).equals(Buffer.from('D0CF11E0A1B11AE1', 'hex'));
  const esXlsx = contenido?.subarray(0, 4).equals(Buffer.from('504B0304', 'hex'));
  if (!esXls && !esXlsx) throw c.invalido('El archivo no parece ser un Excel válido (.xls o .xlsx).');
  try {
    return XLSX.read(contenido, { type: 'buffer', cellDates: false, cellFormula: false, cellHTML: false, bookVBA: false, sheetRows: filas });
  } catch {
    throw c.invalido('No se pudo leer el Excel. Comprueba que no esté dañado ni protegido con contraseña.');
  }
}

function leerFechaCelda(celda) {
  if (celda?.t === 'n') {
    const f = XLSX.SSF.parse_date_code(celda.v);
    if (f) return c.aFecha(`${f.y}-${String(f.m).padStart(2, '0')}-${String(f.d).padStart(2, '0')}`);
  }
  const escrito = String(celda?.v ?? '').trim();
  const partes = escrito.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  const iso = partes ? `${partes[3]}-${partes[2].padStart(2, '0')}-${partes[1].padStart(2, '0')}` : escrito;
  return c.leerFecha(iso, 'La fecha de solicitud del formato (D11) no es válida. Usa DD/MM/AAAA.');
}

/** Devuelve { area, fecha, lineas: [{ producto_id, cantidad, observacion }] } comprobando cada fila con el catálogo. */
function leer(contenido, productos) {
  const libro = abrirLibro(contenido, PRIMERA_FILA + MAXIMO_ITEMS);
  const hoja = libro.Sheets[libro.SheetNames.includes(HOJA) ? HOJA : libro.SheetNames[0]] ?? {};
  const valor = (celda) => String(hoja[celda]?.v ?? '').trim();
  const area = valor('D9');
  if (!area || area.length > 191) throw c.invalido('Completa el campo UNIDAD SOLICITANTE en D9 (máximo 191 caracteres).');
  const fecha = leerFechaCelda(hoja.D11);
  const lineas = [];
  const errores = [];
  const vistos = new Map();
  for (let fila = PRIMERA_FILA; fila < PRIMERA_FILA + MAXIMO_ITEMS; fila += 1) {
    const [pedida, unidad, descripcion, entregada, partida, codigo, observacion] = ['B', 'C', 'D', 'E', 'F', 'G', 'H'].map((col) => valor(col + fila));
    if (![pedida, unidad, descripcion, partida, codigo, observacion].some(Boolean)) continue;
    if (entregada && Number(entregada) !== 0) errores.push(`Fila ${fila}: deja vacía la columna CANTIDAD ENTREGADA; la completa almacén.`);
    if (!descripcion) { errores.push(`Fila ${fila}: falta la descripción del material.`); continue; }
    let cantidad;
    try { cantidad = c.leerNumero(pedida, `La cantidad de la fila ${fila}`); } catch (err) { errores.push(err.message); continue; }
    if (cantidad.lte(0)) { errores.push(`Fila ${fila}: la cantidad debe ser mayor que cero.`); continue; }
    const mismoTexto = (p) => c.normalizar(p.nombre) === c.normalizar(descripcion) && c.normalizar(p.unidad) === c.normalizar(unidad);
    const encontrados = productos.filter((p) => (codigo ? c.normalizar(p.codigo) === c.normalizar(codigo) : mismoTexto(p)));
    if (codigo && !encontrados.length) { errores.push(`Fila ${fila}: el código '${codigo}' no existe en el catálogo de productos.`); continue; }
    if (encontrados.length !== 1) { errores.push(`Fila ${fila}: no se encontró un producto único para '${descripcion}'. Revisa código, descripción y unidad.`); continue; }
    const [producto] = encontrados;
    if (codigo && !mismoTexto(producto)) { errores.push(`Fila ${fila}: la descripción o unidad no coincide con el producto del código '${codigo}'.`); continue; }
    if (vistos.has(producto.id)) { errores.push(`Filas ${vistos.get(producto.id)} y ${fila}: el mismo producto aparece más de una vez; combina sus cantidades en una sola línea.`); continue; }
    vistos.set(producto.id, fila);
    lineas.push({ producto_id: producto.id, cantidad: cantidad.toNumber(), observacion });
  }
  if (errores.length) throw c.invalido(`Revisa el Excel: ${errores.slice(0, 8).join(' ')}`);
  if (!lineas.length) throw c.invalido(`Agrega al menos un producto en las filas ${PRIMERA_FILA} a ${PRIMERA_FILA + MAXIMO_ITEMS - 1}.`);
  return { area, fecha: c.dia(fecha), lineas };
}

module.exports = { PLANTILLA, MIME_XLSX, MAXIMO_ITEMS, generar, leer, abrirLibro };
