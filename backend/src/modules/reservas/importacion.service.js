const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const { PrismaClient } = require('.prisma/integra-app-client');
const prisma = new PrismaClient();
const ApiError = require('../../utils/api-error');

const RUTA_BASE_XLSM = path.join(__dirname, 'templates', 'base_mayusculas.xlsm');

function tieneMacroBase() {
  return fs.existsSync(RUTA_BASE_XLSM);
}

async function inyectarMacroSiExiste(bufferXlsx) {
  if (!tieneMacroBase()) return { buffer: Buffer.from(bufferXlsx), esXlsm: false };

  const baseZip = await JSZip.loadAsync(fs.readFileSync(RUTA_BASE_XLSM));
  const vbaFile = baseZip.file('xl/vbaProject.bin');
  if (!vbaFile) return { buffer: Buffer.from(bufferXlsx), esXlsm: false };
  const vbaBin = await vbaFile.async('nodebuffer');

  const zip = await JSZip.loadAsync(bufferXlsx);
  zip.file('xl/vbaProject.bin', vbaBin);

  // Actualizar [Content_Types].xml
  const ctFile = zip.file('[Content_Types].xml');
  if (ctFile) {
    let ct = await ctFile.async('string');
    ct = ct.replace(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml',
      'application/vnd.ms-excel.sheet.macroEnabled.main+xml'
    );
    if (!ct.includes('Extension="bin"')) {
      ct = ct.replace(
        '</Types>',
        '<Default Extension="bin" ContentType="application/vnd.ms-office.vbaProject"/></Types>'
      );
    }
    zip.file('[Content_Types].xml', ct);
  }

  // Agregar relación vbaProject en xl/_rels/workbook.xml.rels
  const relsPath = 'xl/_rels/workbook.xml.rels';
  const relsFile = zip.file(relsPath);
  if (relsFile) {
    let rels = await relsFile.async('string');
    if (!rels.includes('vbaProject.bin')) {
      const ids = Array.from(rels.matchAll(/Id="rId(\d+)"/g)).map(m => Number(m[1]));
      const nextId = (ids.length ? Math.max(...ids) : 0) + 1;
      rels = rels.replace(
        '</Relationships>',
        `<Relationship Id="rId${nextId}" Type="http://schemas.microsoft.com/office/2006/relationships/vbaProject" Target="vbaProject.bin"/></Relationships>`
      );
      zip.file(relsPath, rels);
    }
  }

  const out = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return { buffer: out, esXlsm: true };
}

const FUENTE_EXCEL = 'Calibri';
const MSG_PLANTILLA_INVALIDA = 'El archivo no coincide con la plantilla oficial. Descargue la plantilla nuevamente y llénela sin modificar los encabezados.';
const FILA_ENCABEZADO = 3;
const FILA_DATOS_INICIO = 4;
const FILA_DATOS_FIN = 203;

const HEADERS_CONSULTORIOS = ['NUMERO_CONSULTORIO*', 'NOMBRE_CONSULTORIO*', 'PISO_O_UBICACION', 'COMPARTIDO*', 'ESTADO*'];
const HEADERS_MEDICOS = [
  'CI*', 'MATRICULA_PROF', 'NOMBRES*', 'APELLIDO_PATERNO*', 'APELLIDO_MATERNO',
  'ESPECIALIDAD*', 'CONSULTORIO_HABITUAL', 'TELEFONO', 'CORREO', 'ESTADO*',
];
const HEADERS_HORARIOS = [
  'NUMERO_CONSULTORIO*', 'ESPECIALIDAD*', 'NOMBRE_MEDICO*', 'CI_MEDICO*',
  'DIAS*', 'TURNO*', 'HORA_INICIO*', 'HORA_FIN*', 'DURACION_MIN*',
  'FICHAS_PRESENCIALES*', 'FICHAS_VIRTUALES*', 'CUPOS_MAX',
  'VIGENTE_DESDE*', 'VIGENTE_HASTA*',
];

const DIAS_MAP = {
  LUN: 1, LUNES: 1,
  MAR: 2, MARTES: 2,
  MIE: 3, MIERCOLES: 3, 'MIÉ': 3, 'MIÉRCOLES': 3,
  JUE: 4, JUEVES: 4,
  VIE: 5, VIERNES: 5,
  SAB: 6, SABADO: 6, 'SÁB': 6, 'SÁBADO': 6,
  DOM: 0, DOMINGO: 0,
};
const DIA_ETIQUETA = ['DOM', 'LUN', 'MAR', 'MIE', 'JUE', 'VIE', 'SAB'];

const BORDE_TABLA = {
  top: { style: 'thin', color: { argb: 'FFD0D7DE' } },
  left: { style: 'thin', color: { argb: 'FFD0D7DE' } },
  bottom: { style: 'thin', color: { argb: 'FFD0D7DE' } },
  right: { style: 'thin', color: { argb: 'FFD0D7DE' } },
};

const BORDE_HEADER = {
  top: { style: 'thin', color: { argb: 'FF0F4C81' } },
  left: { style: 'thin', color: { argb: 'FFFFFFFF' } },
  bottom: { style: 'thin', color: { argb: 'FF0F4C81' } },
  right: { style: 'thin', color: { argb: 'FFFFFFFF' } },
};

function norm(v) {
  return String(v ?? '').trim();
}

function mayus(v) {
  return norm(v).replace(/\s+/g, ' ').toUpperCase();
}

function normKey(v) {
  return norm(v).replace(/\s+/g, ' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

function parseBooleanoEstricto(valor) {
  const k = normKey(valor);
  if (['SI', 'TRUE', 'VERDADERO'].includes(k)) return { valido: true, valor: true };
  if (['NO', 'FALSE', 'FALSO'].includes(k)) return { valido: true, valor: false };
  return { valido: false, valor: null };
}

function colLetra(n) {
  let s = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function textoCelda(cell) {
  const v = cell?.value;
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v === 'object') {
    if (v instanceof Date) return '';
    if (v.result !== undefined && v.result !== null) return String(v.result).trim();
    if (v.formula !== undefined || v.sharedFormula !== undefined) return '';
    if (Array.isArray(v.richText)) return v.richText.map(r => r.text || '').join('').trim();
    if (v.text !== undefined) return String(v.text).trim();
  }
  return String(v).trim();
}

function horaCelda(cell) {
  const v = cell?.value;
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) {
    const h = String(v.getUTCHours()).padStart(2, '0');
    const m = String(v.getUTCMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  }
  if (typeof v === 'number' && v >= 0 && v < 1) {
    const totalMin = Math.round(v * 1440);
    const h = String(Math.floor(totalMin / 60) % 24).padStart(2, '0');
    const m = String(totalMin % 60).padStart(2, '0');
    return `${h}:${m}`;
  }
  const s = textoCelda(cell);
  const m = /^(\d{1,2}):(\d{2})/.exec(s);
  if (m) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return s;
}

function fechaCelda(cell) {
  const v = cell?.value;
  if (v === null || v === undefined || v === '') return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = textoCelda(cell);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dm = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (dm) return `${dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`;
  return s;
}

function aMinutos(hhmm) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function parseDias(raw) {
  const partes = norm(raw)
    .split(/[,;/\s]+/)
    .map(p => p.trim())
    .filter(Boolean);
  if (!partes.length) return { dias: [], invalidos: ['VACÍO'] };
  const dias = new Set();
  const invalidos = [];
  for (const p of partes) {
    const k = normKey(p);
    if (Object.prototype.hasOwnProperty.call(DIAS_MAP, k)) dias.add(DIAS_MAP[k]);
    else invalidos.push(p);
  }
  return { dias: Array.from(dias).sort((a, b) => a - b), invalidos };
}

function solapanHoras(aIni, aFin, bIni, bFin) {
  return aIni < bFin && bIni < aFin;
}

function solapanFechas(aIni, aFin, bIni, bFin) {
  return aIni <= bFin && bIni <= aFin;
}

function extraerPiso(raw) {
  const m = /-?\d+/.exec(norm(raw));
  return m ? Number(m[0]) : 1;
}

function construirHojaInstitucional(wb, nombreHoja, titulo, sedeNombre, headers, widths) {
  const ws = wb.addWorksheet(nombreHoja, {
    views: [{ state: 'frozen', ySplit: FILA_ENCABEZADO }],
  });
  const totalCols = headers.length;
  const lastCol = colLetra(totalCols);

  // Fila 1: Título principal combinado únicamente sobre el ancho de la tabla
  ws.mergeCells(`A1:${lastCol}1`);
  const cTitulo = ws.getCell('A1');
  cTitulo.value = mayus(titulo);
  cTitulo.font = { name: FUENTE_EXCEL, size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  cTitulo.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4C81' } };
  cTitulo.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  ws.getRow(1).height = 28;
  for (let c = 1; c <= totalCols; c++) {
    const cell = ws.getCell(1, c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F4C81' } };
    cell.font = { name: FUENTE_EXCEL, size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  }

  // Fila 2: Subtítulo informativo combinado únicamente sobre el ancho de la tabla
  ws.mergeCells(`A2:${lastCol}2`);
  const cSub = ws.getCell('A2');
  cSub.value = `SEDE: ${mayus(sedeNombre)}  |  LLENAR SIN ALTERAR ENCABEZADOS`;
  cSub.font = { name: FUENTE_EXCEL, size: 9.5, bold: true, color: { argb: 'FF0F4C81' } };
  cSub.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F1F8' } };
  cSub.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  ws.getRow(2).height = 22;
  for (let c = 1; c <= totalCols; c++) {
    const cell = ws.getCell(2, c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE8F1F8' } };
    cell.border = BORDE_TABLA;
  }

  // Fila 3: Encabezados celda por celda (NUNCA estilo a fila entera)
  ws.getRow(FILA_ENCABEZADO).height = 26;
  for (let c = 1; c <= totalCols; c++) {
    const cell = ws.getCell(FILA_ENCABEZADO, c);
    cell.value = headers[c - 1];
    cell.font = { name: FUENTE_EXCEL, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E9A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = BORDE_HEADER;
  }

  // Filas 4 a 203: Área de carga 100% vacía, bordes finos gris claro solo dentro de las columnas de la tabla
  for (let r = FILA_DATOS_INICIO; r <= FILA_DATOS_FIN; r++) {
    for (let c = 1; c <= totalCols; c++) {
      const cell = ws.getCell(r, c);
      cell.font = { name: FUENTE_EXCEL, size: 10, color: { argb: 'FF1F2937' } };
      cell.border = BORDE_TABLA;
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    }
  }

  ws.columns = widths.map(w => ({ width: w }));
  return ws;
}

function validarEncabezadosEstrictos(ws, headersEsperados) {
  if (!ws) throw new ApiError(400, 'plantilla_invalida', MSG_PLANTILLA_INVALIDA);
  const row = ws.getRow(FILA_ENCABEZADO);
  for (let c = 1; c <= headersEsperados.length; c++) {
    const actual = mayus(textoCelda(row.getCell(c)));
    const esperado = mayus(headersEsperados[c - 1]);
    if (actual !== esperado) {
      throw new ApiError(400, 'plantilla_invalida', MSG_PLANTILLA_INVALIDA);
    }
  }
  // Verificar que no existan columnas extra agregadas a la derecha
  const maxCol = Math.max(row.cellCount || 0, ws.columnCount || 0);
  for (let c = headersEsperados.length + 1; c <= maxCol; c++) {
    if (textoCelda(row.getCell(c)) !== '') {
      throw new ApiError(400, 'plantilla_invalida', MSG_PLANTILLA_INVALIDA);
    }
  }
}

function deduplicarEspecialidades(lista) {
  const mapa = new Map();
  for (const e of lista) {
    const k = normKey(e.nombre);
    const prev = mapa.get(k);
    if (!prev || (!prev.codigo && e.codigo)) {
      mapa.set(k, e);
    }
  }
  return Array.from(mapa.values()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

async function cargarCatalogosSede(sedeId) {
  if (!Number.isSafeInteger(sedeId) || sedeId < 1) {
    throw new ApiError(400, 'sede_requerida', 'Seleccione una sede válida en su sesión antes de continuar.');
  }
  const [sede, especialidadesRaw, consultorios, medicos] = await Promise.all([
    prisma.establecimiento.findUnique({ where: { id: sedeId }, select: { id: true, nombre: true, estado: true } }),
    prisma.especialidad.findMany({ where: { activa: true }, orderBy: { id: 'asc' }, select: { id: true, nombre: true, codigo: true, duracionConsulta: true } }),
    prisma.consultorio.findMany({
      where: { activo: true, establecimientoId: sedeId },
      orderBy: { numero: 'asc' },
      select: { id: true, numero: true, nombre: true, establecimientoId: true, especialidadId: true },
    }),
    prisma.medico.findMany({
      where: { estado: 'activo', establecimientoId: sedeId },
      orderBy: [{ apellidoPaterno: 'asc' }, { nombre: 'asc' }],
      select: { id: true, ci: true, nombre: true, apellidoPaterno: true, apellidoMaterno: true, especialidadId: true, establecimientoId: true },
    }),
  ]);
  if (!sede) throw new ApiError(404, 'sede_no_encontrada', 'La sede de su sesión no existe.');
  const especialidadesUnicas = deduplicarEspecialidades(especialidadesRaw);
  const espNombrePorId = new Map(especialidadesRaw.map(e => [e.id, normKey(e.nombre)]));
  return { sede, especialidadesRaw, especialidades: especialidadesUnicas, espNombrePorId, consultorios, medicos };
}

async function generarPlantillaMedicosConsultorios(sedeId) {
  const { sede, especialidades } = await cargarCatalogosSede(sedeId);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'INTEGRA';
  wb.created = new Date();
  wb.views = [{ x: 0, y: 0, width: 10000, height: 20000, firstSheet: 0, activeTab: 0, visibility: 'visible' }];

  // 1. Consultorios (vacía desde fila 4, sin alerta bloqueante de mayúsculas)
  const wsCons = construirHojaInstitucional(
    wb, 'Consultorios', 'CARGA MASIVA DE MÉDICOS Y CONSULTORIOS', sede.nombre,
    HEADERS_CONSULTORIOS, [26, 36, 22, 16, 15]
  );
  for (let r = FILA_DATOS_INICIO; r <= FILA_DATOS_FIN; r++) {
    wsCons.getCell(r, 4).dataValidation = {
      type: 'list',
      allowBlank: false,
      errorStyle: 'stop',
      showErrorMessage: true,
      errorTitle: 'VALOR NO PERMITIDO',
      error: 'SELECCIONE ÚNICAMENTE SI O NO.',
      formulae: ['"SI,NO"'],
    };
    wsCons.getCell(r, 5).dataValidation = {
      type: 'list',
      allowBlank: false,
      errorStyle: 'stop',
      showErrorMessage: true,
      errorTitle: 'VALOR NO PERMITIDO',
      error: 'SELECCIONE ÚNICAMENTE ACTIVO O INACTIVO.',
      formulae: ['"ACTIVO,INACTIVO"'],
    };
  }

  // 2. Medicos (vacía desde fila 4, sin alerta bloqueante de mayúsculas)
  const wsMed = construirHojaInstitucional(
    wb, 'Medicos', 'CARGA MASIVA DE MÉDICOS Y CONSULTORIOS', sede.nombre,
    HEADERS_MEDICOS, [16, 18, 22, 22, 22, 28, 24, 15, 30, 15]
  );
  const espMax = Math.max(especialidades.length + 1, 2);
  for (let r = FILA_DATOS_INICIO; r <= FILA_DATOS_FIN; r++) {
    wsMed.getCell(r, 6).dataValidation = {
      type: 'list',
      allowBlank: false,
      errorStyle: 'stop',
      showErrorMessage: true,
      errorTitle: 'ESPECIALIDAD INVÁLIDA',
      error: 'SELECCIONE UNA ESPECIALIDAD DEL CATÁLOGO OFICIAL.',
      formulae: [`Catalogos_BD!$A$2:$A$${espMax}`],
    };
    wsMed.getCell(r, 10).dataValidation = {
      type: 'list',
      allowBlank: false,
      errorStyle: 'stop',
      showErrorMessage: true,
      errorTitle: 'VALOR NO PERMITIDO',
      error: 'SELECCIONE ÚNICAMENTE ACTIVO O INACTIVO.',
      formulae: ['"ACTIVO,INACTIVO"'],
    };
  }

  // 3. Instrucciones (único lugar de guía)
  const wsInst = wb.addWorksheet('Instrucciones');
  const instLineas = [
    'GUÍA DE LLENADO — MÉDICOS Y CONSULTORIOS',
    `SEDE ASIGNADA AUTOMÁTICAMENTE POR SU SESIÓN: ${mayus(sede.nombre)}`,
    '1. NO MODIFIQUE NI ELIMINE LOS ENCABEZADOS DE LA FILA 3.',
    '2. INGRESE SUS DATOS REALES A PARTIR DE LA FILA 4 EN LAS HOJAS CONSULTORIOS Y MEDICOS.',
    '3. LAS COLUMNAS CON (*) SON OBLIGATORIAS.',
    '4. COMPARTIDO* ES ESTRICTAMENTE BOOLEANO: SELECCIONE SI (TRUE) O NO (FALSE).',
    '5. UN MISMO CONSULTORIO PUEDE COMPARTIRSE ENTRE VARIAS ESPECIALIDADES EN DISTINTOS TURNOS.',
    '6. TODOS LOS TEXTOS SE NORMALIZAN A MAYÚSCULAS (EXCEPTO CORREO EN MINÚSCULAS).',
    '7. SI UN NUMERO_CONSULTORIO O CI YA EXISTE EN SU SEDE, SE ACTUALIZARÁ SIN DUPLICARSE.',
  ];
  instLineas.forEach((linea, idx) => {
    const c = wsInst.getCell(idx + 1, 1);
    c.value = linea;
    c.font = {
      name: FUENTE_EXCEL,
      size: idx === 0 ? 12 : 10,
      bold: idx <= 1,
      color: { argb: idx <= 1 ? 'FF0F4C81' : 'FF1F2937' },
    };
  });
  wsInst.columns = [{ width: 105 }];

  // 4. Catalogos_BD oculta y sin duplicados ni SEDES_ACTIVAS
  const wsCat = wb.addWorksheet('Catalogos_BD', { state: 'hidden' });
  const hCat = wsCat.getCell(1, 1);
  hCat.value = 'ESPECIALIDADES_ACTIVAS';
  hCat.font = { name: FUENTE_EXCEL, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
  hCat.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E9A' } };
  especialidades.forEach((e, idx) => {
    const c = wsCat.getCell(idx + 2, 1);
    c.value = mayus(e.nombre);
    c.font = { name: FUENTE_EXCEL, size: 10 };
  });
  wsCat.columns = [{ width: 34 }];
  await wsCat.protect('integra-catalogo', { selectLockedCells: true, selectUnlockedCells: true });

  return wb.xlsx.writeBuffer();
}

async function generarPlantillaHorarios(sedeId) {
  const { sede, especialidades, espNombrePorId, consultorios, medicos } = await cargarCatalogosSede(sedeId);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'INTEGRA';
  wb.created = new Date();
  wb.views = [{ x: 0, y: 0, width: 10000, height: 20000, firstSheet: 0, activeTab: 0, visibility: 'visible' }];

  // 1. Horarios (vacía desde fila 4, sin alerta bloqueante de mayúsculas, 2 canales: PRESENCIALES y VIRTUALES)
  const wsHor = construirHojaInstitucional(
    wb, 'Horarios', 'CARGA MASIVA DE HORARIOS DE MÉDICOS Y CONSULTORIOS', sede.nombre,
    HEADERS_HORARIOS, [24, 28, 30, 16, 22, 13, 14, 14, 18, 22, 20, 14, 16, 16]
  );

  const conMax = Math.max(consultorios.length + 1, 2);
  const espMax = Math.max(especialidades.length + 1, 2);
  for (let r = FILA_DATOS_INICIO; r <= FILA_DATOS_FIN; r++) {
    if (consultorios.length > 0) {
      wsHor.getCell(r, 1).dataValidation = {
        type: 'list',
        allowBlank: false,
        errorStyle: 'stop',
        showErrorMessage: true,
        errorTitle: 'CONSULTORIO INVÁLIDO',
        error: 'SELECCIONE UN CONSULTORIO DE SU SEDE.',
        formulae: [`Catalogos_BD!$A$2:$A$${conMax}`],
      };
    }
    wsHor.getCell(r, 2).dataValidation = {
      type: 'list',
      allowBlank: false,
      errorStyle: 'stop',
      showErrorMessage: true,
      errorTitle: 'ESPECIALIDAD INVÁLIDA',
      error: 'SELECCIONE UNA ESPECIALIDAD DEL CATÁLOGO OFICIAL.',
      formulae: [`Catalogos_BD!$B$2:$B$${espMax}`],
    };
    wsHor.getCell(r, 3).dataValidation = {
      type: 'list',
      allowBlank: true,
      errorStyle: 'stop',
      showErrorMessage: true,
      errorTitle: 'MÉDICO NO VÁLIDO',
      error: 'Seleccione un médico registrado en la especialidad elegida.',
      formulae: [`=INDIRECT(VLOOKUP(B${r},MAPA_ESP_MEDICOS,2,FALSE))`],
    };
    const cCi = wsHor.getCell(r, 4);
    cCi.numFmt = '@';
    cCi.value = {
      formula: `IF(C${r}="","",IFERROR(VLOOKUP(C${r},CATALOGO_MEDICOS_CI,2,FALSE),""))`,
    };
    wsHor.getCell(r, 6).dataValidation = {
      type: 'list',
      allowBlank: false,
      errorStyle: 'stop',
      showErrorMessage: true,
      errorTitle: 'TURNO INVÁLIDO',
      error: 'SELECCIONE ÚNICAMENTE MAÑANA O TARDE.',
      formulae: ['"MAÑANA,TARDE"'],
    };
    wsHor.getCell(r, 10).dataValidation = {
      type: 'whole',
      operator: 'greaterThanOrEqual',
      allowBlank: false,
      errorStyle: 'stop',
      showErrorMessage: true,
      errorTitle: 'NÚMERO INVÁLIDO',
      error: 'INGRESE UN NÚMERO ENTERO MAYOR O IGUAL A 0.',
      formulae: [0],
    };
    wsHor.getCell(r, 11).dataValidation = {
      type: 'whole',
      operator: 'greaterThanOrEqual',
      allowBlank: false,
      errorStyle: 'stop',
      showErrorMessage: true,
      errorTitle: 'NÚMERO INVÁLIDO',
      error: 'INGRESE UN NÚMERO ENTERO MAYOR O IGUAL A 0.',
      formulae: [0],
    };
    wsHor.getCell(r, 12).value = {
      formula: `IF(COUNTA(J${r}:K${r})=0,"",SUM(J${r}:K${r}))`,
    };
  }

  // 2. COMO_LLENAR
  const wsInst = wb.addWorksheet('COMO_LLENAR');
  const instLineas = [
    'GUÍA DE LLENADO — HORARIOS DE MÉDICOS Y CONSULTORIOS',
    `SEDE ASIGNADA AUTOMÁTICAMENTE POR SU SESIÓN: ${mayus(sede.nombre)}`,
    '1. NO MODIFIQUE NI ELIMINE LOS ENCABEZADOS DE LA FILA 3.',
    '2. INGRESE SUS DATOS REALES A PARTIR DE LA FILA 4 EN LA HOJA HORARIOS.',
    '3. UN MISMO CONSULTORIO PUEDE ATENDER DISTINTAS ESPECIALIDADES SI LOS HORARIOS NO SE SOLAPAN.',
    '4. FORMATO DE DIAS*: LUN,MAR,MIE,JUE,VIE,SAB,DOM SEPARADOS POR COMA.',
    '5. FORMATO DE HORA_INICIO* Y HORA_FIN*: HH:MM (24 HORAS, EJ. 08:00, 12:00).',
    '6. DESGLOSE DE CUPOS (SOLO 2 CANALES): FICHAS_PRESENCIALES* Y FICHAS_VIRTUALES* (ENTEROS >= 0).',
    '   EJEMPLO: 8 PRESENCIALES + 4 VIRTUALES = 12 CUPOS EN CUPOS_MAX (SUMA AUTOMÁTICA).',
    '   LA SUMA NO PUEDE SUPERAR EL MÁXIMO SEGÚN (HORA_FIN - HORA_INICIO) / DURACION_MIN*.',
    '7. EN CADA FILA, PRIMERO ELIJA ESPECIALIDAD* Y LUEGO SELECCIONE EL MÉDICO EN NOMBRE_MEDICO* (DESPLEGABLE).',
    '   CI_MEDICO* SE COMPLETA AUTOMÁTICAMENTE CON SOLO EL NÚMERO DE CI/CARNET.',
    '8. FORMATO DE VIGENTE_DESDE* Y VIGENTE_HASTA*: YYYY-MM-DD (EJ. 2027-01-04).',
  ];
  instLineas.forEach((linea, idx) => {
    const c = wsInst.getCell(idx + 1, 1);
    c.value = linea;
    c.font = {
      name: FUENTE_EXCEL,
      size: idx === 0 ? 12 : 10,
      bold: idx <= 1,
      color: { argb: idx <= 1 ? 'FF0F4C81' : 'FF1F2937' },
    };
  });
  wsInst.columns = [{ width: 108 }];

  // 3. Catalogos_BD oculta y filtrada solo a la sede de la sesión
  const wsCat = wb.addWorksheet('Catalogos_BD', { state: 'hidden' });
  const catHeaders = ['NUMEROS_CONSULTORIO', 'ESPECIALIDADES_ACTIVAS', 'NOMBRE_COMPLETO', 'CI'];
  catHeaders.forEach((h, idx) => {
    const cell = wsCat.getCell(1, idx + 1);
    cell.value = h;
    cell.font = { name: FUENTE_EXCEL, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E9A' } };
  });
  const nombreCompletoMed = m => mayus(`${m.apellidoPaterno} ${m.apellidoMaterno || ''} ${m.nombre}`);
  const maxCat = Math.max(consultorios.length, especialidades.length, medicos.length, 1);
  for (let i = 0; i < maxCat; i++) {
    const m = medicos[i];
    const cNum = wsCat.getCell(i + 2, 1);
    cNum.value = consultorios[i]?.numero ? mayus(consultorios[i].numero) : '';
    cNum.font = { name: FUENTE_EXCEL, size: 10 };

    const cEsp = wsCat.getCell(i + 2, 2);
    cEsp.value = especialidades[i]?.nombre ? mayus(especialidades[i].nombre) : '';
    cEsp.font = { name: FUENTE_EXCEL, size: 10 };

    const cNom = wsCat.getCell(i + 2, 3);
    cNom.value = m ? nombreCompletoMed(m) : '';
    cNom.font = { name: FUENTE_EXCEL, size: 10 };

    const cCiCat = wsCat.getCell(i + 2, 4);
    cCiCat.numFmt = '@';
    cCiCat.value = m?.ci ? mayus(m.ci) : '';
    cCiCat.font = { name: FUENTE_EXCEL, size: 10 };
  }

  wb.definedNames.add(`'Catalogos_BD'!$C$2:$D$${Math.max(medicos.length + 1, 2)}`, 'CATALOGO_MEDICOS_CI');
  // Tabla auxiliar de mapeo (F: ESPECIALIDAD, G: RANGO_MEDICOS) + Named Range por especialidad
  const mapHeaders = ['ESPECIALIDAD_MAPA', 'RANGO_MEDICOS'];
  mapHeaders.forEach((h, idx) => {
    const cell = wsCat.getCell(1, 6 + idx);
    cell.value = h;
    cell.font = { name: FUENTE_EXCEL, size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E9A' } };
  });

  especialidades.forEach((e, idx) => {
    const n = idx + 1;
    const espMayus = mayus(e.nombre);
    const rangeName = `MED_ESP_${n}`;
    const targetCol = 8 + n; // empieza en columna I (9)
    const targetLetra = colLetra(targetCol);

    wsCat.getCell(n + 1, 6).value = espMayus;
    wsCat.getCell(n + 1, 6).font = { name: FUENTE_EXCEL, size: 10 };
    wsCat.getCell(n + 1, 7).value = rangeName;
    wsCat.getCell(n + 1, 7).font = { name: FUENTE_EXCEL, size: 10 };

    const hMed = wsCat.getCell(1, targetCol);
    hMed.value = rangeName;
    hMed.font = { name: FUENTE_EXCEL, size: 10, bold: true };

    const claveEsp = normKey(e.nombre);
    const medDeEsp = medicos.filter(m => espNombrePorId.get(m.especialidadId) === claveEsp);
    if (medDeEsp.length === 0) {
      const c = wsCat.getCell(2, targetCol);
      c.value = 'SIN MEDICOS REGISTRADOS';
      c.font = { name: FUENTE_EXCEL, size: 10 };
      wb.definedNames.add(`'Catalogos_BD'!$${targetLetra}$2:$${targetLetra}$2`, rangeName);
    } else {
      medDeEsp.forEach((m, mi) => {
        const c = wsCat.getCell(mi + 2, targetCol);
        c.value = nombreCompletoMed(m);
        c.font = { name: FUENTE_EXCEL, size: 10 };
      });
      const lastMedRow = medDeEsp.length + 1;
      wb.definedNames.add(`'Catalogos_BD'!$${targetLetra}$2:$${targetLetra}$${lastMedRow}`, rangeName);
    }
  });

  if (especialidades.length > 0) {
    wb.definedNames.add(`'Catalogos_BD'!$F$2:$G$${especialidades.length + 1}`, 'MAPA_ESP_MEDICOS');
  }

  wsCat.columns = [{ width: 22 }, { width: 28 }, { width: 15 }, { width: 34 }, { width: 6 }, { width: 28 }, { width: 16 }];
  await wsCat.protect('integra-catalogo', { selectLockedCells: true, selectUnlockedCells: true });

  return wb.xlsx.writeBuffer();
}

async function procesarMedicosConsultorios(buffer, { dryRun = true, sedeId } = {}) {
  if (!buffer?.length) throw new ApiError(400, 'archivo_requerido', 'Debe adjuntar un archivo Excel (.xlsx).');
  const { sede, especialidades, consultorios: consDb, medicos: medDb } = await cargarCatalogosSede(sedeId);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);

  const wsCons = wb.getWorksheet('Consultorios');
  const wsMed = wb.getWorksheet('Medicos');
  if (!wsCons || !wsMed) throw new ApiError(400, 'plantilla_invalida', MSG_PLANTILLA_INVALIDA);

  validarEncabezadosEstrictos(wsCons, HEADERS_CONSULTORIOS);
  validarEncabezadosEstrictos(wsMed, HEADERS_MEDICOS);

  const espPorNombre = new Map(especialidades.map(e => [normKey(e.nombre), e]));
  const espDefault = especialidades.find(e => /general/i.test(e.nombre)) || especialidades[0];
  const consPorCodigo = new Map(consDb.map(c => [normKey(c.numero), c]));
  const medPorCi = new Map(medDb.map(m => [normKey(m.ci), m]));

  const filas = [];
  const consArchivo = new Map();
  const medArchivo = new Map();
  const consValidados = [];
  const medValidados = [];

  for (let num = FILA_DATOS_INICIO; num <= wsCons.rowCount; num++) {
    const row = wsCons.getRow(num);
    const codigoRaw = textoCelda(row.getCell(1));
    const nombreRaw = textoCelda(row.getCell(2));
    const pisoRawOrig = textoCelda(row.getCell(3));
    const compartidoOrig = textoCelda(row.getCell(4));
    const estadoOrig = textoCelda(row.getCell(5));

    const codigo = mayus(codigoRaw);
    const nombre = mayus(nombreRaw);
    const pisoRaw = mayus(pisoRawOrig);
    const compartidoRaw = mayus(compartidoOrig);
    const estado = mayus(estadoOrig);
    if (!codigo && !nombre && !pisoRaw && !compartidoRaw && !estado) continue;

    const errores = [];
    if (!codigo) errores.push('FALTA NUMERO_CONSULTORIO*');
    if (!nombre) errores.push('FALTA NOMBRE_CONSULTORIO*');
    const comp = parseBooleanoEstricto(compartidoRaw);
    if (!comp.valido) {
      errores.push(`COMPARTIDO* DEBE SER BOOLEANO (SI/NO, TRUE/FALSE). VALOR RECIBIDO: "${compartidoRaw || 'VACÍO'}"`);
    }
    if (!['ACTIVO', 'INACTIVO'].includes(estado)) errores.push('ESTADO* DEBE SER ACTIVO O INACTIVO');

    if (codigo) {
      const key = normKey(codigo);
      const prev = consArchivo.get(key);
      if (prev && (normKey(prev.nombre) !== normKey(nombre) || prev.estado !== estado)) {
        errores.push(`NUMERO_CONSULTORIO DUPLICADO CONTRADICTORIO CON FILA ${prev.fila}`);
      } else {
        consArchivo.set(key, { fila: num, nombre, estado });
      }
    }

    const existente = consPorCodigo.get(normKey(codigo));
    const accion = existente ? 'ACTUALIZAR' : 'CREAR';
    const valida = errores.length === 0;
    const compTexto = comp.valido ? (comp.valor ? 'SI (true)' : 'NO (false)') : 'INVÁLIDO';
    filas.push({
      hoja: 'Consultorios',
      fila: num,
      clave: codigo,
      detalle: `${nombre} · ${mayus(sede.nombre)} · COMPARTIDO: ${compTexto}`,
      compartido: comp.valido ? comp.valor : null,
      accion,
      estado: valida ? 'OK' : 'ERROR',
      errores,
    });
    if (valida) {
      consValidados.push({
        existenteId: existente?.id ?? null,
        sedeId: sede.id,
        establecimientoId: sede.id,
        especialidadId: existente?.especialidadId ?? espDefault?.id,
        numero: codigo,
        nombre,
        piso: extraerPiso(pisoRaw),
        activo: estado === 'ACTIVO',
        compartido: comp.valor,
      });
    }
  }

  for (let num = FILA_DATOS_INICIO; num <= wsMed.rowCount; num++) {
    const row = wsMed.getRow(num);
    const ciOrig = textoCelda(row.getCell(1));
    const matriculaOrig = textoCelda(row.getCell(2));
    const nombresOrig = textoCelda(row.getCell(3));
    const paternoOrig = textoCelda(row.getCell(4));
    const maternoOrig = textoCelda(row.getCell(5));
    const espOrig = textoCelda(row.getCell(6));
    const consHabOrig = textoCelda(row.getCell(7));
    const telOrig = textoCelda(row.getCell(8));
    const correo = norm(textoCelda(row.getCell(9))).toLowerCase();
    const estadoOrig = textoCelda(row.getCell(10));

    const ci = mayus(ciOrig);
    const matricula = mayus(matriculaOrig);
    const nombres = mayus(nombresOrig);
    const paterno = mayus(paternoOrig);
    const materno = mayus(maternoOrig);
    const espRaw = mayus(espOrig);
    const consHab = mayus(consHabOrig);
    const telefono = norm(telOrig);
    const estado = mayus(estadoOrig);
    if (!ci && !nombres && !paterno && !espRaw && !matricula && !correo) continue;

    const errores = [];
    if (!ci) errores.push('FALTA CI*');
    if (!nombres) errores.push('FALTA NOMBRES*');
    if (!paterno) errores.push('FALTA APELLIDO_PATERNO*');
    const esp = espPorNombre.get(normKey(espRaw));
    if (!esp) errores.push(`ESPECIALIDAD NO VÁLIDA EN CATÁLOGO: "${espRaw}"`);
    if (!['ACTIVO', 'INACTIVO'].includes(estado)) errores.push('ESTADO* DEBE SER ACTIVO O INACTIVO');

    if (ci) {
      const key = normKey(ci);
      const prev = medArchivo.get(key);
      if (prev && (normKey(prev.nombres) !== normKey(nombres) || normKey(prev.paterno) !== normKey(paterno) || normKey(prev.espRaw) !== normKey(espRaw))) {
        errores.push(`CI DUPLICADO CONTRADICTORIO CON FILA ${prev.fila}`);
      } else {
        medArchivo.set(key, { fila: num, nombres, paterno, espRaw });
      }
    }

    const existente = medPorCi.get(normKey(ci));
    const accion = existente ? 'ACTUALIZAR' : 'CREAR';
    const valida = errores.length === 0;
    filas.push({
      hoja: 'Medicos',
      fila: num,
      clave: ci,
      detalle: `${paterno} ${materno}, ${nombres} · ${espRaw}${consHab ? ' · ' + consHab : ''}`,
      accion,
      estado: valida ? 'OK' : 'ERROR',
      errores,
    });
    if (valida) {
      medValidados.push({
        existenteId: existente?.id ?? null,
        ci,
        registroProfesional: matricula || existente?.registroProfesional || `RP-${ci}`,
        nombre: nombres,
        apellidoPaterno: paterno,
        apellidoMaterno: materno || '',
        especialidadId: esp.id,
        establecimientoId: sede.id,
        sedeId: sede.id,
        telefono: telefono || '',
        email: correo || '',
        estado: estado === 'ACTIVO' ? 'activo' : 'inactivo',
      });
    }
  }

  if (filas.length === 0) {
    throw new ApiError(400, 'archivo_vacio', 'El archivo no contiene filas con datos desde la fila 4.');
  }

  const total = filas.length;
  const erroresCount = filas.filter(f => f.estado === 'ERROR').length;
  const validas = total - erroresCount;
  const nuevos = filas.filter(f => f.estado === 'OK' && f.accion === 'CREAR').length;
  const actualizaciones = filas.filter(f => f.estado === 'OK' && f.accion === 'ACTUALIZAR').length;

  let aplicado = false;
  if (!dryRun && erroresCount === 0 && validas > 0) {
    await prisma.$transaction(async tx => {
      for (const c of consValidados) {
        if (c.existenteId) {
          await tx.consultorio.update({
            where: { id: c.existenteId },
            data: { nombre: c.nombre, piso: c.piso, activo: c.activo },
          });
        } else {
          await tx.consultorio.create({
            data: {
              sedeId: c.sedeId,
              establecimientoId: c.establecimientoId,
              especialidadId: c.especialidadId,
              numero: c.numero,
              nombre: c.nombre,
              piso: c.piso,
              activo: c.activo,
            },
          });
        }
      }
      for (const m of medValidados) {
        if (m.existenteId) {
          await tx.medico.update({
            where: { id: m.existenteId },
            data: {
              nombre: m.nombre,
              apellidoPaterno: m.apellidoPaterno,
              apellidoMaterno: m.apellidoMaterno,
              registroProfesional: m.registroProfesional,
              especialidadId: m.especialidadId,
              telefono: m.telefono,
              email: m.email,
              estado: m.estado,
            },
          });
        } else {
          await tx.medico.create({
            data: {
              sedeId: m.sedeId,
              establecimientoId: m.establecimientoId,
              ci: m.ci,
              nombre: m.nombre,
              apellidoPaterno: m.apellidoPaterno,
              apellidoMaterno: m.apellidoMaterno,
              registroProfesional: m.registroProfesional,
              especialidadId: m.especialidadId,
              telefono: m.telefono,
              email: m.email,
              estado: m.estado,
            },
          });
        }
      }
    });
    aplicado = true;
  }

  return {
    tipo: 'medicos-consultorios',
    sede: mayus(sede.nombre),
    dryRun,
    aplicado,
    resumen: { total, validas, errores: erroresCount, nuevos, actualizaciones },
    filas,
  };
}

async function procesarHorarios(buffer, { dryRun = true, sedeId } = {}) {
  if (!buffer?.length) throw new ApiError(400, 'archivo_requerido', 'Debe adjuntar un archivo Excel (.xlsx).');
  const { sede, especialidades, espNombrePorId, consultorios, medicos } = await cargarCatalogosSede(sedeId);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.getWorksheet('Horarios');
  if (!ws) throw new ApiError(400, 'plantilla_invalida', MSG_PLANTILLA_INVALIDA);

  validarEncabezadosEstrictos(ws, HEADERS_HORARIOS);

  const espPorNombre = new Map(especialidades.map(e => [normKey(e.nombre), e]));
  const consPorNum = new Map(consultorios.map(c => [normKey(c.numero), c]));
  const medPorCi = new Map(medicos.map(m => [normKey(m.ci), m]));
  const medPorNombre = new Map(medicos.map(m => [normKey(`${m.apellidoPaterno} ${m.apellidoMaterno || ''} ${m.nombre}`), m]));

  const bloquesExistentesDb = await prisma.planificacionMedica.findMany({
    where: { estado: 'activo', establecimientoId: sede.id },
    select: {
      id: true, establecimientoId: true, consultorioId: true, medicoId: true,
      especialidadId: true, fecha: true, horaInicio: true, horaFin: true,
      especialidad: { select: { nombre: true } },
      consultorio: { select: { numero: true } },
      medico: { select: { ci: true } },
    },
  });

  const filas = [];
  const validados = [];
  const agendaExcel = [];

  for (let num = FILA_DATOS_INICIO; num <= ws.rowCount; num++) {
    const row = ws.getRow(num);
    const conOrig = textoCelda(row.getCell(1));
    const espOrig = textoCelda(row.getCell(2));
    const nomOrig = textoCelda(row.getCell(3));
    const ciOrig = textoCelda(row.getCell(4));
    const diasOrig = textoCelda(row.getCell(5));
    const turnoOrig = textoCelda(row.getCell(6));

    const conRaw = mayus(conOrig);
    const espRaw = mayus(espOrig);
    const nomRef = mayus(nomOrig);
    const ciInput = mayus(ciOrig);
    const ciRaw = ciInput.includes(' - ') ? ciInput.split(' - ')[0].trim() : ciInput;
    const diasRaw = mayus(diasOrig);
    const turnoRaw = mayus(turnoOrig);
    const horaIni = horaCelda(row.getCell(7));
    const horaFin = horaCelda(row.getCell(8));
    const durRaw = Number(textoCelda(row.getCell(9)));
    const presTxt = textoCelda(row.getCell(10));
    const virtTxt = textoCelda(row.getCell(11));
    const cuposTxt = textoCelda(row.getCell(12));
    const desde = fechaCelda(row.getCell(13));
    const hasta = fechaCelda(row.getCell(14));

    // Ignorar filas vacías que solo contienen fórmulas automáticas en CI_MEDICO* o CUPOS_MAX
    if (!conRaw && !espRaw && !nomRef && !ciRaw && !diasRaw && !turnoRaw && !horaIni && !horaFin && !presTxt && !virtTxt && !desde && !hasta) continue;

    const errores = [];
    const consultorio = consPorNum.get(normKey(conRaw));
    if (!consultorio) errores.push(`NUMERO_CONSULTORIO "${conRaw}" NO PERTENECE A SU SEDE (${mayus(sede.nombre)})`);

    const esp = espPorNombre.get(normKey(espRaw));
    if (!esp) errores.push(`ESPECIALIDAD NO VÁLIDA EN CATÁLOGO: "${espRaw}"`);

    const sinMedicos = nomRef === 'SIN MEDICOS REGISTRADOS' || ciInput === 'SIN MEDICOS REGISTRADOS';
    const medico = sinMedicos
      ? null
      : (ciRaw ? medPorCi.get(normKey(ciRaw)) : null) || (nomRef ? medPorNombre.get(normKey(nomRef)) : null);
    if (sinMedicos) {
      errores.push(`NO HAY MÉDICOS REGISTRADOS PARA LA ESPECIALIDAD "${espRaw}" EN SU SEDE (${mayus(sede.nombre)})`);
    } else if (!medico) {
      errores.push(`MÉDICO/CI "${ciRaw || nomRef}" NO PERTENECE A SU SEDE (${mayus(sede.nombre)})`);
    } else if (esp && espNombrePorId.get(medico.especialidadId) !== normKey(esp.nombre)) {
      errores.push(`EL MÉDICO CI ${medico.ci} NO PERTENECE A LA ESPECIALIDAD "${espRaw}"`);
    }

    const { dias, invalidos } = parseDias(diasRaw);
    if (invalidos.length) errores.push(`DÍAS INVÁLIDOS: ${invalidos.join(', ')} (USE LUN,MAR,MIE,JUE,VIE,SAB,DOM)`);

    const hIniMin = aMinutos(horaIni);
    const hFinMin = aMinutos(horaFin);
    if (hIniMin === null) errores.push(`HORA_INICIO INVÁLIDA: "${horaIni}" (USE HH:MM)`);
    if (hFinMin === null) errores.push(`HORA_FIN INVÁLIDA: "${horaFin}" (USE HH:MM)`);
    if (hIniMin !== null && hFinMin !== null && hIniMin >= hFinMin) {
      errores.push(`HORA_INICIO (${horaIni}) DEBE SER MENOR QUE HORA_FIN (${horaFin})`);
    }
    if (!Number.isFinite(durRaw) || durRaw <= 0) errores.push('DURACION_MIN* DEBE SER MAYOR A 0');

    const presNum = presTxt === '' ? NaN : Number(presTxt);
    const virtNum = virtTxt === '' ? NaN : Number(virtTxt);
    const presOk = Number.isInteger(presNum) && presNum >= 0;
    const virtOk = Number.isInteger(virtNum) && virtNum >= 0;
    if (!presOk) errores.push(`FICHAS_PRESENCIALES* DEBE SER UN ENTERO >= 0 (RECIBIDO: "${presTxt || 'VACÍO'}")`);
    if (!virtOk) errores.push(`FICHAS_VIRTUALES* DEBE SER UN ENTERO >= 0 (RECIBIDO: "${virtTxt || 'VACÍO'}")`);

    const sumaFichas = (presOk ? presNum : 0) + (virtOk ? virtNum : 0);
    if (presOk && virtOk && sumaFichas <= 0) {
      errores.push('LA SUMA DE FICHAS_PRESENCIALES* + FICHAS_VIRTUALES* DEBE SER MAYOR A 0');
    }

    if (presOk && virtOk && hIniMin !== null && hFinMin !== null && hIniMin < hFinMin && Number.isFinite(durRaw) && durRaw > 0) {
      const maxPosibles = Math.floor((hFinMin - hIniMin) / durRaw);
      if (sumaFichas > maxPosibles) {
        errores.push(
          `LA SUMA DE FICHAS (${sumaFichas}) SUPERA EL MÁXIMO POSIBLE (${maxPosibles}) PARA ${horaIni}-${horaFin} CON DURACIÓN DE ${durRaw} MIN`
        );
      }
    }

    if (presOk && virtOk && cuposTxt !== '') {
      const cuposNum = Number(cuposTxt);
      if (!Number.isFinite(cuposNum) || cuposNum !== sumaFichas) {
        errores.push(`CUPOS_MAX (${cuposTxt}) NO COINCIDE CON LA SUMA DE FICHAS (${sumaFichas})`);
      }
    }

    const fechaOk = /^\d{4}-\d{2}-\d{2}$/.test(desde) && /^\d{4}-\d{2}-\d{2}$/.test(hasta);
    if (!fechaOk) errores.push('VIGENTE_DESDE* Y VIGENTE_HASTA* DEBEN TENER FORMATO YYYY-MM-DD');
    else if (desde > hasta) errores.push(`VIGENTE_DESDE (${desde}) DEBE SER <= VIGENTE_HASTA (${hasta})`);

    if (errores.length === 0 && consultorio && medico && esp) {
      for (const prev of agendaExcel) {
        if (!solapanFechas(desde, hasta, prev.desde, prev.hasta)) continue;
        const diaComun = dias.find(d => prev.dias.includes(d));
        if (diaComun === undefined) continue;
        if (!solapanHoras(hIniMin, hFinMin, prev.horaInicioMin, prev.horaFinMin)) continue;

        if (prev.consultorioId === consultorio.id) {
          errores.push(
            `CHOQUE EN ${consultorio.numero} EL DÍA ${DIA_ETIQUETA[diaComun]} DE ${horaIni} A ${horaFin} CON ${prev.espNombre} (${prev.horaInicio}-${prev.horaFin}, FILA ${prev.fila})`
          );
        }
        if (prev.medicoId === medico.id && prev.consultorioId !== consultorio.id) {
          errores.push(
            `CHOQUE DE MÉDICO CI ${medico.ci} EL DÍA ${DIA_ETIQUETA[diaComun]} DE ${horaIni} A ${horaFin}: YA ASIGNADO EN ${prev.consultorioNumero} (${prev.horaInicio}-${prev.horaFin}, FILA ${prev.fila})`
          );
        }
      }

      for (const b of bloquesExistentesDb) {
        const bFecha = b.fecha.toISOString().slice(0, 10);
        if (bFecha < desde || bFecha > hasta) continue;
        const bDow = b.fecha.getUTCDay();
        if (!dias.includes(bDow)) continue;
        const bIni = aMinutos(b.horaInicio);
        const bFin = aMinutos(b.horaFin);
        if (bIni === null || bFin === null || !solapanHoras(hIniMin, hFinMin, bIni, bFin)) continue;

        if (b.consultorioId === consultorio.id) {
          errores.push(
            `CHOQUE EN ${consultorio.numero} EL ${bFecha} (${DIA_ETIQUETA[bDow]}) DE ${horaIni} A ${horaFin} CON BD: ${mayus(b.especialidad?.nombre)} (${b.horaInicio}-${b.horaFin})`
          );
          break;
        }
        if (b.medicoId === medico.id && b.consultorioId !== consultorio.id) {
          errores.push(
            `CHOQUE DE MÉDICO CI ${medico.ci} EL ${bFecha} (${DIA_ETIQUETA[bDow]}) DE ${horaIni} A ${horaFin} CON BD EN ${b.consultorio?.numero} (${b.horaInicio}-${b.horaFin})`
          );
          break;
        }
      }

      if (errores.length === 0) {
        const registro = {
          fila: num,
          sedeId: sede.id,
          establecimientoId: sede.id,
          consultorioId: consultorio.id,
          consultorioNumero: consultorio.numero,
          especialidadId: esp.id,
          espNombre: mayus(esp.nombre),
          medicoId: medico.id,
          ci: medico.ci,
          dias,
          turno: turnoRaw,
          horaInicio: horaIni,
          horaFin,
          horaInicioMin: hIniMin,
          horaFinMin: hFinMin,
          duracionCitaMinutos: Math.round(durRaw),
          cuposPresenciales: presNum,
          cuposVirtuales: virtNum,
          desde,
          hasta,
        };
        agendaExcel.push(registro);
        validados.push(registro);
      }
    }

    const valida = errores.length === 0;
    filas.push({
      hoja: 'Horarios',
      fila: num,
      clave: `${conRaw} · ${medico?.ci || ciRaw || nomRef}`,
      detalle: `${espRaw} · ${diasRaw} · ${horaIni}-${horaFin} (${desde} A ${hasta})`,
      presenciales: presOk ? presNum : null,
      virtuales: virtOk ? virtNum : null,
      cuposMax: presOk && virtOk ? sumaFichas : null,
      accion: 'CREAR',
      estado: valida ? 'OK' : 'ERROR',
      errores,
    });
  }

  if (filas.length === 0) {
    throw new ApiError(400, 'archivo_vacio', 'El archivo no contiene filas con datos desde la fila 4.');
  }

  const total = filas.length;
  const erroresCount = filas.filter(f => f.estado === 'ERROR').length;
  const validas = total - erroresCount;
  let aplicado = false;
  let bloquesCreados = 0;

  if (!dryRun && erroresCount === 0 && validados.length > 0) {
    await prisma.$transaction(async tx => {
      for (const h of validados) {
        const fIni = new Date(`${h.desde}T00:00:00.000Z`);
        const fFin = new Date(`${h.hasta}T00:00:00.000Z`);
        for (let d = new Date(fIni); d <= fFin; d.setUTCDate(d.getUTCDate() + 1)) {
          if (!h.dias.includes(d.getUTCDay())) continue;
          const fechaCopia = new Date(d.getTime());
          await tx.planificacionMedica.create({
            data: {
              sedeId: h.sedeId,
              establecimientoId: h.establecimientoId,
              especialidadId: h.especialidadId,
              consultorioId: h.consultorioId,
              medicoId: h.medicoId,
              fecha: fechaCopia,
              horaInicio: h.horaInicio,
              horaFin: h.horaFin,
              duracionCitaMinutos: h.duracionCitaMinutos,
              cuposPresenciales: h.cuposPresenciales,
              cuposVirtuales: h.cuposVirtuales,
              estado: 'activo',
            },
          });
          bloquesCreados++;
        }
      }
    });
    aplicado = true;
  }

  return {
    tipo: 'horarios',
    sede: mayus(sede.nombre),
    dryRun,
    aplicado,
    bloquesCreados,
    resumen: { total, validas, errores: erroresCount, nuevos: validas, actualizaciones: 0 },
    filas,
  };
}

module.exports = {
  generarPlantillaMedicosConsultorios,
  generarPlantillaHorarios,
  procesarMedicosConsultorios,
  procesarHorarios,
  inyectarMacroSiExiste,
  tieneMacroBase,
};
