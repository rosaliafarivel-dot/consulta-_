'use strict';

const ExcelJS = require('exceljs');
const ApiError = require('../../utils/api-error');
const {
  ENCABEZADOS_EXACTOS,
  CLAVES_COLUMNA,
  CATALOGOS,
  limpiarEspacios,
  normalizarHeader,
  parsearFecha,
  validarLote,
} = require('./catalogos');

const HOJA_OBJETIVO = 'Planilla_Afiliacion';
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FILAS = 2000;

function extraerValorCelda(cell) {
  if (!cell) return '';
  const v = cell.value;
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if (v.result !== undefined) return v.result;
    if (v.text !== undefined) return v.text;
    if (Array.isArray(v.richText)) return v.richText.map(rt => rt.text || '').join('');
    if (v.hyperlink && v.text) return v.text;
    return '';
  }
  return v;
}

function textoCelda(cell) {
  const v = extraerValorCelda(cell);
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    const dd = String(v.getUTCDate()).padStart(2, '0');
    const mm = String(v.getUTCMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}/${v.getUTCFullYear()}`;
  }
  return limpiarEspacios(v);
}

async function parsearExcel(buffer) {
  if (!buffer || buffer.length === 0) {
    throw new ApiError(422, 'archivo_vacio', 'El archivo está vacío. Descargue la plantilla oficial y complete sus registros.');
  }
  if (buffer.length > MAX_BYTES) {
    throw new ApiError(413, 'archivo_demasiado_grande', 'El archivo supera el límite máximo permitido de 5 MB.');
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new ApiError(422, 'excel_invalido', 'No se pudo leer el archivo .xlsx. Verifique que no esté dañado ni protegido con contraseña.');
  }

  const ws = workbook.getWorksheet(HOJA_OBJETIVO);
  if (!ws) {
    throw new ApiError(
      422,
      'hoja_no_encontrada',
      `El archivo no contiene la hoja "${HOJA_OBJETIVO}". Utilice la plantilla oficial Plantilla_Planilla_Afiliacion_INTEGRA.xlsx.`,
    );
  }

  // Metadatos del empleador (Fila 5)
  const metadatos = {
    razonSocial: textoCelda(ws.getCell('A5')),
    patronalNit: textoCelda(ws.getCell('E5')),
    periodo: textoCelda(ws.getCell('G5')),
    fechaPresentacion: textoCelda(ws.getCell('I5')),
  };

  // Verificar exactamente los 17 encabezados en Fila 8 (A8:Q8)
  const headersInvalidos = [];
  for (let i = 0; i < ENCABEZADOS_EXACTOS.length; i += 1) {
    const col = i + 1;
    const esperado = ENCABEZADOS_EXACTOS[i];
    const obtenido = textoCelda(ws.getCell(8, col));
    if (normalizarHeader(obtenido) !== normalizarHeader(esperado)) {
      headersInvalidos.push(`Columna ${String.fromCharCode(65 + i)}: se esperaba "${esperado}" y se encontró "${obtenido || '(vacío)'}".`);
    }
  }
  if (headersInvalidos.length > 0) {
    throw new ApiError(
      422,
      'encabezados_invalidos',
      `Los encabezados de la fila 8 no coinciden con la plantilla oficial. ${headersInvalidos.slice(0, 4).join(' ')}`,
    );
  }

  // Leer filas de datos desde la Fila 9 en adelante
  const filasRaw = [];
  const lastRow = Math.min(ws.rowCount || 8, 8 + MAX_FILAS + 50);

  for (let r = 9; r <= lastRow; r += 1) {
    const row = ws.getRow(r);
    const registro = { filaExcel: r };
    let tieneContenido = false;

    for (let i = 0; i < CLAVES_COLUMNA.length; i += 1) {
      const clave = CLAVES_COLUMNA[i];
      const valRaw = extraerValorCelda(row.getCell(i + 1));

      if (clave === 'fechaNacimiento') {
        const parsed = parsearFecha(valRaw);
        if (parsed) {
          registro[clave] = parsed.iso;
          tieneContenido = true;
        } else {
          const str = limpiarEspacios(valRaw);
          registro[clave] = str;
          if (str !== '') tieneContenido = true;
        }
      } else {
        const str = limpiarEspacios(valRaw);
        registro[clave] = str;
        if (str !== '') tieneContenido = true;
      }
    }

    if (!tieneContenido) continue;
    filasRaw.push(registro);
    if (filasRaw.length > MAX_FILAS) {
      throw new ApiError(422, 'demasiadas_filas', `La planilla supera el máximo permitido de ${MAX_FILAS} trabajadores por carga inicial.`);
    }
  }

  if (filasRaw.length === 0) {
    throw new ApiError(
      422,
      'sin_registros',
      'No se encontraron trabajadores a partir de la fila 9 en la hoja Planilla_Afiliacion.',
    );
  }

  const validado = validarLote(filasRaw);
  return {
    metadatos,
    ...validado,
  };
}

async function generarPlantillaExcel(empresa = null) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Portal del Empleador — INTEGRA (CSCyRA)';
  wb.created = new Date();

  const headerStyle = (cell, bgHex, fgHex = 'FFFFFFFF', bold = true, size = 10) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgHex } };
    cell.font = { bold, color: { argb: fgHex }, size, name: 'Calibri' };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD6CCC2' } },
      left: { style: 'thin', color: { argb: 'FFD6CCC2' } },
      bottom: { style: 'thin', color: { argb: 'FFD6CCC2' } },
      right: { style: 'thin', color: { argb: 'FFD6CCC2' } },
    };
  };

  // --- Hoja 4 primero para tener rangos claros ---
  const wsCat = wb.addWorksheet('Catalogos', { views: [{ state: 'frozen', ySplit: 4 }] });
  wsCat.mergeCells('A1:F1');
  wsCat.getCell('A1').value = 'CATÁLOGOS OFICIALES DE VALIDACIÓN — PORTAL DEL EMPLEADOR / INTEGRA';
  headerStyle(wsCat.getCell('A1'), 'FF221C17', 'FFFFFFFF', true, 12);
  wsCat.getRow(1).height = 28;
  wsCat.mergeCells('A2:F2');
  wsCat.getCell('A2').value = 'Estos listados alimentan automáticamente los menús desplegables de la planilla. No elimine ni renombre esta pestaña.';
  headerStyle(wsCat.getCell('A2'), 'FFFFF8E1', 'FF5C4B3B', false, 10);
  wsCat.getRow(2).height = 20;

  const catHeaders = ['DOCUMENTO', 'LUGAR DE EXPEDICIÓN', 'SEXO', 'ESTADO CIVIL', 'NACIONALIDAD', 'TIPO DE SANGRE'];
  const catLists = [
    CATALOGOS.documento,
    CATALOGOS.lugarExpedicion,
    CATALOGOS.sexo,
    CATALOGOS.estadoCivil,
    CATALOGOS.nacionalidad,
    CATALOGOS.tipoSangre,
  ];
  catHeaders.forEach((h, i) => {
    const c = wsCat.getCell(4, i + 1);
    c.value = h;
    headerStyle(c, 'FF3A3028', 'FFFFFFFF', true, 10);
    wsCat.getColumn(i + 1).width = i === 1 ? 22 : 18;
    catLists[i].forEach((val, rIdx) => {
      const cell = wsCat.getCell(5 + rIdx, i + 1);
      cell.value = val;
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rIdx % 2 === 0 ? 'FFFFFFFF' : 'FFFAF8F5' } };
    });
  });

  // --- Hoja 1: Planilla_Afiliacion ---
  const ws = wb.addWorksheet(HOJA_OBJETIVO, { views: [{ state: 'frozen', ySplit: 8 }] });
  const obligatorios = [
    'OBLIGATORIO', 'OBLIGATORIO', 'OPCIONAL', 'OBLIGATORIO', 'OBLIGATORIO', 'OBLIGATORIO',
    'OPCIONAL', 'OBLIGATORIO', 'OBLIGATORIO', 'OBLIGATORIO', 'OBLIGATORIO', 'OPCIONAL',
    'OBLIGATORIO', 'OPCIONAL', 'OBLIGATORIO', 'OPCIONAL', 'OPCIONAL',
  ];
  const anchos = [15, 18, 15, 20, 22, 20, 20, 20, 15, 17, 17, 16, 17, 18, 30, 16, 26];
  anchos.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  ws.mergeCells('A1:Q1');
  ws.getCell('A1').value = 'PLANTILLA OFICIAL DE PLANILLA Y AFILIACIÓN MASIVA DE TRABAJADORES';
  headerStyle(ws.getCell('A1'), 'FF221C17', 'FFFFFFFF', true, 13);
  ws.getRow(1).height = 30;

  ws.mergeCells('A2:Q2');
  ws.getCell('A2').value = 'PORTAL DEL EMPLEADOR  •  Sincronización Simultánea con Módulo de Afiliaciones (Sistema INTEGRA)';
  headerStyle(ws.getCell('A2'), 'FF2C241D', 'FFF3EDE6', false, 10);
  ws.getRow(2).height = 20;

  ws.mergeCells('A3:Q3');
  ws.getCell('A3').value = 'IMPORTANTE: Complete sus registros a partir de la Fila 9. No modifique los encabezados de la Fila 8 ni elimine columnas para garantizar la carga automática en INTEGRA.';
  headerStyle(ws.getCell('A3'), 'FFFFF8E1', 'FF5C4B3B', false, 10);
  ws.getRow(3).height = 22;

  const metaDefs = [
    ['A4:D4', 'RAZÓN SOCIAL / EMPLEADOR', 'A5:D5', empresa?.razonSocial || ''],
    ['E4:F4', 'N° PATRONAL / NIT', 'E5:F5', empresa?.numeroPatronal || empresa?.nit || ''],
    ['G4:H4', 'PERIODO (MM/AAAA)', 'G5:H5', ''],
    ['I4:J4', 'FECHA DE PRESENTACIÓN', 'I5:J5', ''],
    ['K4:L4', 'TOTAL TRABAJADORES', 'K5:L5', { formula: 'MAX(COUNTA(B9:B208),COUNTA(E9:E208))', result: 0 }],
    ['M4:N4', 'REGISTROS COMPLETOS', 'M5:N5', { formula: 'COUNTIFS(A9:A208,"<>",B9:B208,"<>",D9:D208,"<>",E9:E208,"<>",F9:F208,"<>",H9:H208,"<>",I9:I208,"<>",J9:J208,"<>",K9:K208,"<>",M9:M208,"<>",O9:O208,"<>")', result: 0 }],
    ['O4:Q4', 'REGISTROS CON DATOS FALTANTES', 'O5:Q5', { formula: 'MAX(0,K5-M5)', result: 0 }],
  ];
  metaDefs.forEach(([rLabel, label, rVal, val], idx) => {
    ws.mergeCells(rLabel);
    const cLabel = ws.getCell(rLabel.split(':')[0]);
    cLabel.value = label;
    headerStyle(cLabel, 'FFF2F0ED', 'FF3A3028', true, 9);

    ws.mergeCells(rVal);
    const cVal = ws.getCell(rVal.split(':')[0]);
    cVal.value = val;
    const bg = idx === 4 ? 'FFFFF4E8' : idx === 5 ? 'FFEBF6EE' : idx === 6 ? 'FFFFF8E1' : 'FFFFFDF9';
    headerStyle(cVal, bg, 'FF221C17', idx >= 4, 10);
  });
  ws.getRow(4).height = 20;
  ws.getRow(5).height = 24;

  // Fila 7: etiqueta OBLIGATORIO / OPCIONAL
  obligatorios.forEach((txt, i) => {
    const cell = ws.getCell(7, i + 1);
    cell.value = txt;
    headerStyle(cell, txt === 'OBLIGATORIO' ? 'FFFDF1E6' : 'FFF2F0ED', txt === 'OBLIGATORIO' ? 'FF9A3412' : 'FF5C5047', true, 8);
  });
  ws.getRow(7).height = 18;

  // Fila 8: encabezados exactos
  ENCABEZADOS_EXACTOS.forEach((h, i) => {
    const cell = ws.getCell(8, i + 1);
    cell.value = h;
    headerStyle(cell, 'FF3A3028', 'FFFFFFFF', true, 9);
  });
  ws.getRow(8).height = 28;
  ws.autoFilter = 'A8:Q208';

  // Validaciones desplegables en filas 9..208
  const validaciones = [
    { col: 'A', range: '=Catalogos!$A$5:$A$8', allowBlank: false },
    { col: 'D', range: '=Catalogos!$B$5:$B$14', allowBlank: false },
    { col: 'I', range: '=Catalogos!$C$5:$C$6', allowBlank: false },
    { col: 'J', range: '=Catalogos!$D$5:$D$9', allowBlank: false },
    { col: 'K', range: '=Catalogos!$E$5:$E$14', allowBlank: true },
    { col: 'P', range: '=Catalogos!$F$5:$F$13', allowBlank: true },
  ];
  for (let r = 9; r <= 208; r += 1) {
    ws.getCell(`H${r}`).numFmt = 'DD/MM/YYYY';
    ws.getCell(`B${r}`).numFmt = '@';
    ws.getCell(`C${r}`).numFmt = '@';
    ws.getCell(`L${r}`).numFmt = '@';
    ws.getCell(`M${r}`).numFmt = '@';
    validaciones.forEach(v => {
      ws.getCell(`${v.col}${r}`).dataValidation = {
        type: 'list',
        allowBlank: v.allowBlank,
        formulae: [v.range],
        showErrorMessage: true,
        errorTitle: 'Valor no permitido',
        error: 'Seleccione un valor válido de la lista desplegable.',
      };
    });
  }

  // --- Hoja 2: Ejemplo_Llenado ---
  const wsEj = wb.addWorksheet('Ejemplo_Llenado', { views: [{ state: 'frozen', ySplit: 8 }] });
  anchos.forEach((w, i) => { wsEj.getColumn(i + 1).width = w; });
  wsEj.mergeCells('A1:Q1');
  wsEj.getCell('A1').value = 'EJEMPLO DE LLENADO — PLANILLA Y AFILIACIÓN MASIVA DE TRABAJADORES';
  headerStyle(wsEj.getCell('A1'), 'FF2B4239', 'FFFFFFFF', true, 12);
  wsEj.getRow(1).height = 28;
  wsEj.mergeCells('A2:Q2');
  wsEj.getCell('A2').value = 'REFERENCIA VISUAL: No suba esta hoja; llene la pestaña Planilla_Afiliacion.';
  headerStyle(wsEj.getCell('A2'), 'FF375449', 'FFFFFFFF', false, 10);
  wsEj.getRow(2).height = 20;
  ENCABEZADOS_EXACTOS.forEach((h, i) => {
    const c = wsEj.getCell(8, i + 1);
    c.value = h;
    headerStyle(c, 'FF3A3028', 'FFFFFFFF', true, 9);
  });
  const ejemplos = [
    ['CI', '3245455', '1B', 'LP', 'JULIA', 'FUENTES', 'RADA', '14/05/1988', 'FEMENINO', 'CASADO(A)', 'BOLIVIANA', '22415678', '71543210', 'Sopocachi', 'Av. 20 de Octubre N° 2145', 'O+', 'julia.fuentes@ejemplo.bo'],
    ['CI', '4546564', '', 'CB', 'ANIBAL', 'ARCE', 'VEGA', '03/11/1991', 'MASCULINO', 'SOLTERO(A)', 'BOLIVIANA', '', '76234567', 'Cala Cala', 'C. América Oeste N° 412', 'A+', 'anibal.arce@ejemplo.bo'],
  ];
  ejemplos.forEach((fila, idx) => {
    fila.forEach((v, colIdx) => {
      const c = wsEj.getCell(9 + idx, colIdx + 1);
      c.value = v;
      c.alignment = { vertical: 'middle' };
    });
  });

  // --- Hoja 3: Instrucciones_y_Mapeo ---
  const wsIns = wb.addWorksheet('Instrucciones_y_Mapeo');
  wsIns.getColumn(1).width = 16;
  wsIns.getColumn(2).width = 80;
  wsIns.mergeCells('A1:B1');
  wsIns.getCell('A1').value = 'GUÍA DE LLENADO — PORTAL DEL EMPLEADOR ↔ INTEGRA';
  headerStyle(wsIns.getCell('A1'), 'FF221C17', 'FFFFFFFF', true, 12);
  wsIns.getRow(1).height = 28;
  [
    ['Paso 1', 'Complete los datos del empleador en la fila 5 de la pestaña Planilla_Afiliacion.'],
    ['Paso 2', 'Ingrese los trabajadores desde la Fila 9. No modifique los encabezados de la Fila 8.'],
    ['Paso 3', 'Separe DOCUMENTO (CI, CE, PASAPORTE, RUN), N° DOCUMENTO (solo número) y COMPLEMENTO (ej. 1A, 1B).'],
    ['Paso 4', 'Suba el archivo .xlsx en la pestaña Afiliación Masiva Inicial del Portal del Empleador.'],
    ['Paso 5', 'Revise o corrija cualquier error en la grilla editable y confirme. La carga se realiza una única vez.'],
  ].forEach(([p, d], i) => {
    const r = 3 + i;
    wsIns.getCell(r, 1).value = p;
    wsIns.getCell(r, 2).value = d;
    headerStyle(wsIns.getCell(r, 1), 'FFFDF1E6', 'FF9A3412', true, 10);
    wsIns.getCell(r, 2).alignment = { vertical: 'middle', wrapText: true };
  });

  // Reordenar hojas para que Planilla_Afiliacion sea la primera pestaña visible
  ws.orderNo = 0;
  wsEj.orderNo = 1;
  wsIns.orderNo = 2;
  wsCat.orderNo = 3;

  return wb.xlsx.writeBuffer();
}

module.exports = {
  HOJA_OBJETIVO,
  MAX_BYTES,
  MAX_FILAS,
  parsearExcel,
  generarPlantillaExcel,
};
