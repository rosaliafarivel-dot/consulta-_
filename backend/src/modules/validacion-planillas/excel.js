const { randomUUID } = require('node:crypto');
const ExcelJS = require('exceljs');
const yauzl = require('yauzl');
const ApiError = require('../../utils/api-error');

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILAS = 5000;
const MAX_EXPANDIDO = 32 * 1024 * 1024;
const CAMPOS = {
  tipoDocumento: 'Tipo de documento',
  numeroDocumento: 'Documento de identidad',
  complemento: 'Complemento',
  nombres: 'Nombres',
  primerApellido: 'Primer apellido',
  segundoApellido: 'Segundo apellido',
  diasPagados: 'Días pagados',
  haberBasico: 'Haber básico',
  bonoAntiguedad: 'Bono de antigüedad',
  bonoProduccion: 'Bono de producción',
  subsidioFrontera: 'Subsidio de frontera',
  horasExtras: 'Horas extras',
  dominicales: 'Dominicales',
  otrosBonos: 'Otros bonos',
};
const CLAVES = Object.keys(CAMPOS);
const SALARIOS = CLAVES.slice(6);
const META = {
  borrador: 'Borrador', version: 'Versión', periodo: 'Período', id: 'Registro',
  observaciones: 'Observaciones', hoja: 'Hoja original', fila: 'Fila original',
  errores: 'Detalle de errores', acciones: 'Acciones requeridas', editables: 'Campos editables',
};
const normalizar = (valor) => String(valor ?? '').normalize('NFC').trim().replace(/\s+/g, ' ')
  .toUpperCase().normalize('NFD').replace(/([AEIOU])\u0301/g, '$1').normalize('NFC');

function archivoInvalido(mensaje) {
  return new ApiError(422, 'xlsx_invalido', mensaje);
}

// Lee cada miembro con límites reales antes de que ExcelJS expanda el libro.
function comprobarPaquete(buffer) {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error) return reject(error);
      let total = 0;
      let entradas = 0;
      let libro = false;
      const nombres = new Set();
      const fallar = (err) => { zip.close(); reject(err); };
      zip.on('error', fallar);
      zip.on('end', () => libro ? resolve() : reject(Error('Libro ausente')));
      zip.on('entry', (entry) => {
        const nombre = entry.fileName;
        if (++entradas > 160 || nombres.has(nombre) || total + entry.uncompressedSize > MAX_EXPANDIDO
          || /(?:^|\/)(?:externalLinks|embeddings|activeX|vbaProject[^/]*)(?:\/|$)/i.test(nombre)) {
          return fallar(Error('Contenido no permitido'));
        }
        nombres.add(nombre);
        libro ||= nombre === 'xl/workbook.xml';
        if (nombre.endsWith('/')) return zip.readEntry();
        zip.openReadStream(entry, (err, stream) => {
          if (err) return fallar(err);
          const relaciones = nombre.endsWith('.rels') || nombre === '[Content_Types].xml';
          const partes = [];
          stream.on('error', fallar);
          stream.on('data', (chunk) => {
            total += chunk.length;
            if (total > MAX_EXPANDIDO) {
              stream.destroy();
              fallar(Error('Contenido demasiado grande'));
            } else if (relaciones) partes.push(chunk);
          });
          stream.on('end', () => {
            if (relaciones && /TargetMode\s*=\s*["']External["']|macroEnabled/i.test(Buffer.concat(partes).toString('utf8'))) {
              return fallar(Error('Contenido externo o macros'));
            }
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}

function columnas(hoja, encabezados) {
  const porTitulo = new Map(Object.entries(encabezados).map(([clave, titulo]) => [normalizar(titulo), clave]));
  const indices = {};
  hoja.getRow(1).eachCell((cell, indice) => {
    const clave = typeof cell.value === 'string' ? porTitulo.get(normalizar(cell.value)) : null;
    if (!clave) throw archivoInvalido(`La hoja «${hoja.name}» contiene una columna no reconocida en ${cell.address}.`);
    if (indices[clave]) throw archivoInvalido(`La columna «${encabezados[clave]}» está repetida en «${hoja.name}».`);
    indices[clave] = indice;
  });
  const faltan = Object.keys(encabezados).filter(clave => !indices[clave]);
  if (faltan.length) throw archivoInvalido(`Faltan columnas en «${hoja.name}»: ${faltan.map(c => encabezados[c]).join(', ')}.`);
  return indices;
}

function validarArchivo(archivo) {
  if (!archivo || !/\.xlsx$/i.test(archivo.originalname) || archivo.buffer.length > MAX_BYTES) {
    throw archivoInvalido('Seleccione un archivo XLSX de hasta 5 MB.');
  }
}

async function leerArchivo(archivo, subsanacion = false) {
  validarArchivo(archivo);
  const libro = new ExcelJS.Workbook();
  try {
    await comprobarPaquete(archivo.buffer);
    await libro.xlsx.load(archivo.buffer);
  } catch {
    throw archivoInvalido('El XLSX está dañado, supera el límite de procesamiento o contiene macros o referencias externas.');
  }
  const encabezados = subsanacion ? { ...META, ...CAMPOS } : CAMPOS;
  const filas = [];
  for (const hoja of libro.worksheets) {
    if (!subsanacion && hoja.name === 'Instrucciones') continue;
    if (hoja.state !== 'visible' || hoja.columnCount > Object.keys(encabezados).length || hoja.rowCount > MAX_FILAS + 1) {
      throw archivoInvalido('El archivo contiene hojas ocultas, columnas adicionales o más de 5.000 filas.');
    }
    const indices = columnas(hoja, encabezados);
    hoja.eachRow((row, fila) => {
      if (fila === 1) return;
      const datos = {}, celdas = {}, invalidas = [];
      for (const [clave, indice] of Object.entries(indices)) {
        const cell = row.getCell(indice);
        const valor = cell.value;
        celdas[clave] = cell.address;
        if (valor === null || typeof valor === 'number' || (typeof valor === 'string' && valor.length <= 2400)) {
          datos[clave] = typeof valor === 'string' ? valor.trim() : valor;
        } else {
          invalidas.push(clave);
          datos[clave] = null;
        }
      }
      if (!invalidas.length && Object.values(datos).every(v => v === null || v === '')) return;
      if (filas.length >= MAX_FILAS) throw archivoInvalido('El máximo es de 5.000 registros por archivo.');
      filas.push({ id: randomUUID(), hoja: hoja.name, fila, celdas, datos, invalidas });
    });
  }
  if (!filas.length) throw archivoInvalido('El XLSX no contiene registros para procesar.');
  return filas;
}

async function generarExcel(registros = null) {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'INTEGRA 2.0 - CSCyRA';
  const hoja = libro.addWorksheet(registros ? 'Subsanación' : 'Planilla salarial', { views: [{ state: 'frozen', ySplit: 1 }] });
  const encabezados = registros ? { ...META, ...CAMPOS } : CAMPOS;
  hoja.columns = Object.entries(encabezados).map(([key, header]) => ({
    key, header, width: ['errores', 'acciones', 'editables'].includes(key) ? 44 : Math.max(18, header.length + 3),
    style: ['numeroDocumento', 'complemento', 'id', 'borrador', 'periodo'].includes(key) ? { numFmt: '@' } : {},
  }));
  hoja.getRow(1).font = { color: { argb: 'FFFFFFFF' }, bold: true };
  hoja.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF744326' } };
  if (registros) hoja.addRows(registros);
  return Buffer.from(await libro.xlsx.writeBuffer());
}

module.exports = { MAX_BYTES, MAX_FILAS, CAMPOS, CLAVES, SALARIOS, normalizar, validarArchivo, leerArchivo, generarExcel };
