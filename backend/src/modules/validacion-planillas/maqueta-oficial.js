'use strict';

const ExcelJS = require('exceljs');
const { createHash } = require('node:crypto');
const ApiError = require('../../utils/api-error');

const HOJA_SIGEP = 'Planilla de Sueldos';

const ENCABEZADOS_MAQUETA = [
  'Nombre Completo',
  'Doc. Identificación',
  'Nac.',
  'Fecha de Nac.',
  'Item / Baja',
  'Días Trab.',
  'Nro. Cuenta Bancaria',
  'Puesto Organiz. / Función (Contratos)',
  'Haber Básico',
  'Bono Antigüedad',
  'Otros Ingresos',
  'Total Ingresos',
  'RC-IVA',
  'AFP',
  'Otros Descuentos',
  'Total Descuentos',
  'Líquido Pagable',
];

const EXTENSIONES_BO = new Set(['LP', 'CB', 'SC', 'OR', 'PT', 'TJ', 'CH', 'BE', 'PD', 'EXT', 'CBBA', 'SCZ', 'LPZ', 'ORU', 'PTS', 'TJA', 'CHQ', 'BEN', 'PND']);
const ALIAS_EXT = { CBBA: 'CB', SCZ: 'SC', LPZ: 'LP', ORU: 'OR', PTS: 'PT', TJA: 'TJ', CHQ: 'CH', BEN: 'BE', PND: 'PD' };

const FECHA_DMY_RE = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/;
const FECHA_ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const CARNET_VALIDO_RE = /^[0-9A-Za-z]+(?:-[0-9A-Za-z]{1,4})?(?:\s+[A-Za-z]{2,4})?$/;

function limpiar(valor) {
  return String(valor ?? '').replace(/\s+/g, ' ').trim();
}

function normalizarHeader(valor) {
  return limpiar(valor)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

function normalizarNombre(valor) {
  return limpiar(valor)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function nombresCoinciden(nombrePlanilla, nombreOficial) {
  const a = normalizarNombre(nombrePlanilla);
  const b = normalizarNombre(nombreOficial);
  if (!a || !b) return false;
  if (a === b) return true;
  const tokensA = a.split(' ').filter(Boolean).sort();
  const tokensB = b.split(' ').filter(Boolean).sort();
  return tokensA.length === tokensB.length && tokensA.every((t, i) => t === tokensB[i]);
}

function parsearCarnet(valor) {
  const raw = limpiar(valor).toUpperCase().replace(/\s+/g, ' ');
  if (!raw) return { raw: '', completo: '', base: '', complemento: '', extension: '' };
  const partes = raw.split(' ');
  let extension = '';
  let cuerpo = partes[0] || '';
  if (partes.length >= 2) {
    const posibleExt = partes[partes.length - 1];
    if (EXTENSIONES_BO.has(posibleExt)) {
      extension = ALIAS_EXT[posibleExt] || posibleExt;
      cuerpo = partes.slice(0, -1).join('');
    }
  }
  const [baseRaw, compRaw] = cuerpo.split('-');
  const base = limpiar(baseRaw);
  const complemento = limpiar(compRaw);
  const baseComp = complemento ? `${base}-${complemento}` : base;
  const completo = extension ? `${baseComp} ${extension}` : baseComp;
  return { raw, completo, base, complemento, extension };
}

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

function parsearNumero(valor) {
  if (valor === null || valor === undefined || valor === '') return 0;
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : NaN;
  const texto = limpiar(valor).replace(/\s/g, '').replace(/,/g, '');
  if (!texto) return 0;
  const n = Number(texto);
  return Number.isFinite(n) ? n : NaN;
}

function parsearFecha(valor) {
  if (valor === null || valor === undefined || valor === '') return null;
  let y; let m; let d;
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    y = valor.getUTCFullYear();
    m = valor.getUTCMonth() + 1;
    d = valor.getUTCDate();
  } else if (typeof valor === 'number' && Number.isFinite(valor) && valor > 0) {
    const dt = new Date(Math.round((valor - 25569) * 86400 * 1000));
    if (Number.isNaN(dt.getTime())) return null;
    y = dt.getUTCFullYear();
    m = dt.getUTCMonth() + 1;
    d = dt.getUTCDate();
  } else {
    const txt = limpiar(valor);
    let match = FECHA_DMY_RE.exec(txt);
    if (match) {
      d = Number(match[1]);
      m = Number(match[2]);
      y = Number(match[3]);
    } else {
      match = FECHA_ISO_RE.exec(txt);
      if (match) {
        y = Number(match[1]);
        m = Number(match[2]);
        d = Number(match[3]);
      } else {
        return null;
      }
    }
  }
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== m || check.getUTCDate() !== d) return null;
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return { iso: `${y}-${mm}-${dd}`, dmy: `${dd}/${mm}/${y}` };
}

function redondear2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function agregarObs(lista, fila, carnet, campo, detalle, comoCorregir, fase) {
  lista.push({
    fase,
    fila,
    carnet: carnet || '—',
    campo,
    detalle,
    comoCorregir,
  });
}

function esFilaResumen(nombre) {
  const n = normalizarHeader(nombre);
  return n.startsWith('TOTALES') || n.startsWith('TOTAL FUNCIONARIOS');
}

const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

function infoPeriodo(periodoIso) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(periodoIso || '').trim());
  const ahora = new Date();
  const anio = match ? Number(match[1]) : ahora.getUTCFullYear();
  const mes = match ? Number(match[2]) : (ahora.getUTCMonth() + 1);
  const ultimoDia = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const mm = String(mes).padStart(2, '0');
  return {
    periodo: `${anio}-${mm}`,
    anio,
    mes,
    mesNombre: MESES_ES[mes - 1],
    rango: `Del 01/${mm}/${anio} Al ${String(ultimoDia).padStart(2, '0')}/${mm}/${anio}`,
  };
}

/**
 * Genera la plantilla oficial SIGEP "Planilla de Sueldos" (17 columnas A–Q),
 * con todos los metadatos pre-llenados desde INTEGRA y el período seleccionado
 * (filas de trabajadores 10–109 limpias para llenar).
 */
async function generarPlantillaMaqueta(empresa = null, periodoIso = null) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Portal del Empleador — INTEGRA (CSCyRA)';
  wb.created = new Date();

  const ws = wb.addWorksheet(HOJA_SIGEP, {
    views: [{ state: 'frozen', ySplit: 9 }],
  });

  const anchos = [34, 18, 8, 15, 11, 10, 20, 32, 14, 14, 14, 14, 12, 12, 14, 14, 15];
  anchos.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  const bordeFino = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };
  const estilo = (cell, bg, fg, bold = false, size = 10, align = 'left') => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cell.font = { bold, color: { argb: fg }, size, name: 'Calibri' };
    cell.alignment = { vertical: 'middle', horizontal: align, wrapText: true };
    cell.border = bordeFino;
  };

  const hoy = new Date().toISOString().slice(0, 10);
  const per = infoPeriodo(periodoIso);
  const razon = empresa?.razonSocial || 'NOMBRE DE LA ENTIDAD / INSTITUCIÓN';
  const patronal = empresa?.numeroPatronal || empresa?.nit || 'XXX-XX-XXXX';
  const nit = empresa?.nit || patronal;
  const urh = empresa?.regionalPatronal ? `URH ${empresa.regionalPatronal}` : razon;

  ws.mergeCells('A1:Q1');
  ws.getCell('A1').value = razon.toUpperCase();
  estilo(ws.getCell('A1'), 'FF1F3B5C', 'FFFFFFFF', true, 13, 'center');
  ws.getRow(1).height = 28;

  ws.mergeCells('A2:Q2');
  ws.getCell('A2').value = `PLANILLA MENSUAL DE SUELDOS - N° PATRONAL ${patronal} | NIT ${nit}`;
  estilo(ws.getCell('A2'), 'FF2C4A6E', 'FFFFFFFF', true, 11, 'center');
  ws.getRow(2).height = 22;

  ws.mergeCells('A3:Q3');
  ws.getCell('A3').value = `Mes: ${per.mesNombre} | Gestión: ${per.anio} | Planilla N°: BORRADOR | Tipo: Ordinaria | Estado: PLANTILLA OFICIAL SIGEP`;
  estilo(ws.getCell('A3'), 'FFF8FAFC', 'FF334155', false, 9, 'center');
  ws.getRow(3).height = 20;

  ws.getRow(4).height = 8;

  const metaRows = [
    [5, [
      ['A5:B5', 'Entidades:', true], ['C5:D5', `Patronal ${patronal} · NIT ${nit}`, false],
      ['E5:F5', 'Periodo de Pago:', true], ['G5:I5', per.rango, false],
      ['J5:K5', 'Modalidad:', true], ['L5:M5', 'PERSONAL DE PLANTA', false],
      ['N5:O5', 'Fecha Impresión:', true], ['P5:Q5', hoy, false],
    ]],
    [6, [
      ['A6:B6', 'URH:', true], ['C6:D6', urh, false],
      ['E6:F6', 'Fecha Elaboración:', true], ['G6:I6', hoy, false],
      ['J6:K6', 'Usuario:', true], ['L6:M6', patronal, false],
      ['N6:O6', 'Ambiente / Reporte:', true], ['P6:Q6', 'PLANTILLA / SIGEP_CSC', false],
    ]],
    [7, [
      ['A7:B7', 'Estructura Prog.:', true], ['C7:I7', 'UE: 1 | Prog: 0 | Proy: 0 | Act: 1 | Fuente: 10 | Org: 111', false],
      ['J7:K7', 'Sello 1 (Ref.):', true], ['L7:M7', 'CSCyRA · Cotizaciones', false],
      ['N7:O7', 'Sello 2 (Ref.):', true], ['P7:Q7', `${razon} RR.HH.`, false],
    ]],
  ];

  metaRows.forEach(([rNum, defs]) => {
    defs.forEach(([rango, txt, esEtiqueta]) => {
      ws.mergeCells(rango);
      const cell = ws.getCell(rango.split(':')[0]);
      cell.value = txt;
      estilo(cell, 'FFF8FAFC', esEtiqueta ? 'FF1F3B5C' : 'FF334155', esEtiqueta, 9, 'left');
    });
    ws.getRow(rNum).height = 20;
  });

  ws.getRow(8).height = 8;

  // Fila 9: Encabezados exactos de la planilla SIGEP (A9:Q9)
  ENCABEZADOS_MAQUETA.forEach((h, i) => {
    const c = ws.getCell(9, i + 1);
    c.value = h;
    estilo(c, 'FF1F3B5C', 'FFFFFFFF', true, 9, 'center');
  });
  ws.getRow(9).height = 34;

  // Filas 10..109 vacías (listas para llenar, sin datos reales ni de prueba)
  const FILA_INICIO = 10;
  const FILA_FIN = 109;
  for (let r = FILA_INICIO; r <= FILA_FIN; r += 1) {
    ws.getCell(r, 1).numFmt = '@';
    ws.getCell(r, 2).numFmt = '@';
    ws.getCell(r, 3).numFmt = '@';
    ws.getCell(r, 4).numFmt = 'DD/MM/YYYY';
    ws.getCell(r, 5).numFmt = '@';
    ws.getCell(r, 6).numFmt = '0';
    ws.getCell(r, 7).numFmt = '@';
    ws.getCell(r, 8).numFmt = '@';

    // Fórmulas seguras (vacías mientras no se llene Nombre o Documento)
    ws.getCell(r, 12).value = { formula: `IF(COUNTA(A${r}:B${r})=0,"",SUM(I${r}:K${r}))` };
    ws.getCell(r, 13).value = { formula: `IF(COUNTA(A${r}:B${r})=0,"",ROUND(L${r}*0.13,2))` };
    ws.getCell(r, 14).value = { formula: `IF(COUNTA(A${r}:B${r})=0,"",ROUND(L${r}*0.1271,2))` };
    ws.getCell(r, 16).value = { formula: `IF(COUNTA(A${r}:B${r})=0,"",SUM(M${r}:O${r}))` };
    ws.getCell(r, 17).value = { formula: `IF(COUNTA(A${r}:B${r})=0,"",L${r}-P${r})` };

    for (let c = 1; c <= 17; c += 1) {
      const cell = ws.getCell(r, c);
      cell.border = bordeFino;
      cell.alignment = {
        vertical: 'middle',
        horizontal: c >= 9 ? 'right' : (c === 1 || c === 8 ? 'left' : 'center'),
      };
      if (c >= 9) cell.numFmt = '#,##0.00';
      if (r % 2 === 1) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      }
    }
  }

  // Filas de totales (110 y 111) + contador (113)
  const agregarFilaTotal = (rNum, titulo) => {
    ws.mergeCells(`A${rNum}:H${rNum}`);
    const cTit = ws.getCell(`A${rNum}`);
    cTit.value = titulo;
    estilo(cTit, 'FFEDF2F7', 'FF1F3B5C', true, 10, 'left');
    for (let c = 9; c <= 17; c += 1) {
      const colLetra = ws.getColumn(c).letter;
      const cell = ws.getCell(rNum, c);
      cell.value = { formula: `SUM(${colLetra}${FILA_INICIO}:${colLetra}${FILA_FIN})` };
      cell.numFmt = '#,##0.00';
      estilo(cell, 'FFEDF2F7', 'FF1F3B5C', true, 10, 'right');
    }
    ws.getRow(rNum).height = 22;
  };
  agregarFilaTotal(110, 'Totales por Estructura Programática:');
  agregarFilaTotal(111, 'Totales:');

  ws.mergeCells('A113:Q113');
  const cCount = ws.getCell('A113');
  cCount.value = { formula: `"Total Funcionarios: "&COUNTA(B${FILA_INICIO}:B${FILA_FIN})` };
  estilo(cCount, 'FFFFFFFF', 'FF334155', true, 10, 'left');
  ws.getRow(113).height = 20;

  return wb.xlsx.writeBuffer();
}

function encontrarFilaEncabezados(ws) {
  const maxBuscar = Math.min(18, ws.rowCount || 18);
  const esperados = ENCABEZADOS_MAQUETA.map(normalizarHeader);
  for (let r = 1; r <= maxBuscar; r += 1) {
    const fila = ws.getRow(r);
    const obtenidos = [];
    for (let c = 1; c <= 17; c += 1) {
      obtenidos.push(normalizarHeader(extraerValorCelda(fila.getCell(c))));
    }
    if (obtenidos.every((val, i) => val === esperados[i])) {
      return r;
    }
  }
  return -1;
}

/**
 * FASE A: Validación de archivo, estructura SIGEP (A–Q), formatos y coherencia aritmética.
 * NO consulta la base de datos.
 */
async function parsearYValidarFaseA(buffer) {
  if (!buffer || buffer.length === 0) {
    throw new ApiError(422, 'archivo_vacio', 'El archivo está vacío. Descargue la plantilla oficial y complete sus trabajadores.');
  }

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buffer);
  } catch {
    throw new ApiError(422, 'excel_invalido', 'No se pudo leer el archivo Excel. Verifique que sea un .xlsx válido y no esté protegido.');
  }

  const ws = wb.getWorksheet(HOJA_SIGEP) || wb.worksheets[0];
  if (!ws) {
    throw new ApiError(422, 'sin_hojas', 'El archivo Excel no contiene ninguna hoja con datos.');
  }

  const headerRow = encontrarFilaEncabezados(ws);
  if (headerRow === -1) {
    const rTest = ws.getRow(9).hasValues ? 9 : 1;
    const encontradas = [];
    for (let c = 1; c <= 17; c += 1) {
      const val = limpiar(extraerValorCelda(ws.getRow(rTest).getCell(c)));
      if (val) encontradas.push(val);
    }
    return {
      fase: 'FASE_A',
      aprobado: false,
      puedeConvalidar: false,
      nombreHoja: ws.name,
      filaEncabezado: null,
      resumen: { total: 0, validos: 0, conObservacion: 1 },
      observaciones: [{
        fase: 'FASE_A',
        fila: rTest,
        carnet: '—',
        campo: 'Encabezados',
        detalle: `La estructura no coincide con la plantilla oficial SIGEP de 17 columnas (A–Q). Se detectaron ${encontradas.length} encabezado(s).`,
        comoCorregir: 'Descargue la plantilla oficial "Planilla de Sueldos" y conserve exactamente los encabezados de la Fila 9 (A9:Q9).',
      }],
      registros: [],
    };
  }

  const hoyIso = new Date().toISOString().slice(0, 10);
  const observaciones = [];
  const registros = [];
  const filasConError = new Set();

  for (let r = headerRow + 1; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r);
    const nombreRaw = extraerValorCelda(row.getCell(1));
    const docRaw = extraerValorCelda(row.getCell(2));

    if (esFilaResumen(nombreRaw)) break;

    let tieneDato = false;
    for (let c = 1; c <= 17; c += 1) {
      const v = extraerValorCelda(row.getCell(c));
      // Ignorar filas que solo tienen fórmulas vacías ("")
      if (v instanceof Date) { tieneDato = true; break; }
      if (typeof v === 'number' && c <= 11) { tieneDato = true; break; }
      if (typeof v === 'string' && limpiar(v) !== '' && c <= 11) { tieneDato = true; break; }
    }
    if (!tieneDato) continue;

    const nombreCompleto = limpiar(nombreRaw);
    const carnetRaw = limpiar(docRaw);
    const nac = limpiar(extraerValorCelda(row.getCell(3))).toUpperCase() || 'BO';
    const fechaNacRaw = extraerValorCelda(row.getCell(4));
    const itemBaja = limpiar(extraerValorCelda(row.getCell(5)));
    const diasTrabRaw = extraerValorCelda(row.getCell(6));
    const cuentaBancaria = limpiar(extraerValorCelda(row.getCell(7)));
    const puesto = limpiar(extraerValorCelda(row.getCell(8)));

    const haberBasico = parsearNumero(extraerValorCelda(row.getCell(9)));
    const bonoAntiguedad = parsearNumero(extraerValorCelda(row.getCell(10)));
    const otrosIngresos = parsearNumero(extraerValorCelda(row.getCell(11)));
    const totalIngRaw = extraerValorCelda(row.getCell(12));
    const rcIvaRaw = extraerValorCelda(row.getCell(13));
    const afpRaw = extraerValorCelda(row.getCell(14));
    const otrosDescuentos = parsearNumero(extraerValorCelda(row.getCell(15)));
    const totalDescRaw = extraerValorCelda(row.getCell(16));
    const liquidoRaw = extraerValorCelda(row.getCell(17));

    const carnetInfo = parsearCarnet(carnetRaw);
    const fechaNacInfo = parsearFecha(fechaNacRaw);
    const diasTrab = parsearNumero(diasTrabRaw);

    const erroresFila = [];

    if (!nombreCompleto) {
      erroresFila.push(['Nombre Completo', 'Campo obligatorio vacío.', 'Ingrese apellidos y nombres completos del trabajador.']);
    }
    if (!carnetRaw) {
      erroresFila.push(['Doc. Identificación', 'Campo obligatorio vacío.', 'Ingrese el número de carnet (ej. 9201005 o 9201005 LP).']);
    } else if (!CARNET_VALIDO_RE.test(carnetInfo.raw) || !/\d{4,}/.test(carnetInfo.base)) {
      erroresFila.push(['Doc. Identificación', `Formato inválido "${carnetRaw}".`, 'Use solo número, complemento opcional y extensión (ej. 9201005 LP o 4567123-1A).']);
    }
    if (fechaNacRaw !== '' && fechaNacRaw !== null && fechaNacRaw !== undefined) {
      if (!fechaNacInfo) {
        erroresFila.push(['Fecha de Nac.', `Fecha inválida "${limpiar(fechaNacRaw)}".`, 'Use formato DD/MM/AAAA (ej. 14/05/1990).']);
      } else if (fechaNacInfo.iso < '1920-01-01' || fechaNacInfo.iso > hoyIso) {
        erroresFila.push(['Fecha de Nac.', `Fecha fuera de rango (${fechaNacInfo.dmy}).`, 'Verifique la fecha de nacimiento.']);
      }
    }
    if (!Number.isFinite(diasTrab) || diasTrab <= 0 || diasTrab > 31) {
      erroresFila.push(['Días Trab.', `Valor inválido "${limpiar(diasTrabRaw)}".`, 'Ingrese un número de días entre 1 y 31.']);
    }
    if (!puesto) {
      erroresFila.push(['Puesto Organiz. / Función', 'Campo obligatorio vacío.', 'Indique el puesto o función del trabajador.']);
    }
    if (!Number.isFinite(haberBasico) || haberBasico < 0) {
      erroresFila.push(['Haber Básico', 'Monto inválido o negativo.', 'Ingrese un importe numérico mayor o igual a 0.']);
    }
    if (!Number.isFinite(bonoAntiguedad) || bonoAntiguedad < 0) {
      erroresFila.push(['Bono Antigüedad', 'Monto inválido o negativo.', 'Ingrese un importe numérico mayor o igual a 0.']);
    }
    if (!Number.isFinite(otrosIngresos) || otrosIngresos < 0) {
      erroresFila.push(['Otros Ingresos', 'Monto inválido o negativo.', 'Ingrese un importe numérico mayor o igual a 0.']);
    }
    if (!Number.isFinite(otrosDescuentos) || otrosDescuentos < 0) {
      erroresFila.push(['Otros Descuentos', 'Monto inválido o negativo.', 'Ingrese un importe numérico mayor o igual a 0.']);
    }

    const totalIngCalc = redondear2((haberBasico || 0) + (bonoAntiguedad || 0) + (otrosIngresos || 0));
    const rcIvaNum = rcIvaRaw === '' || rcIvaRaw === null ? 0 : parsearNumero(rcIvaRaw);
    const afpNum = afpRaw === '' || afpRaw === null ? 0 : parsearNumero(afpRaw);
    const totalDescCalc = redondear2((rcIvaNum || 0) + (afpNum || 0) + (otrosDescuentos || 0));
    const liquidoCalc = redondear2(totalIngCalc - totalDescCalc);

    // Si el archivo trajo valores literales/cacheados distintos en L, P o Q, verificar coherencia
    if (totalIngRaw !== '' && totalIngRaw !== null && Number.isFinite(parsearNumero(totalIngRaw))) {
      const valL = redondear2(parsearNumero(totalIngRaw));
      if (Math.abs(valL - totalIngCalc) > 0.05) {
        erroresFila.push(['Total Ingresos', `Valor (${valL.toFixed(2)}) no coincide con la suma de ingresos (${totalIngCalc.toFixed(2)}).`, 'Use la fórmula =SUM(I:K) o corrija el monto.']);
      }
    }
    if (totalDescRaw !== '' && totalDescRaw !== null && Number.isFinite(parsearNumero(totalDescRaw))) {
      const valP = redondear2(parsearNumero(totalDescRaw));
      if (Math.abs(valP - totalDescCalc) > 0.05) {
        erroresFila.push(['Total Descuentos', `Valor (${valP.toFixed(2)}) no coincide con RC-IVA + AFP + Otros Desc. (${totalDescCalc.toFixed(2)}).`, 'Use la fórmula =SUM(M:O) o corrija el monto.']);
      }
    }
    if (liquidoRaw !== '' && liquidoRaw !== null && Number.isFinite(parsearNumero(liquidoRaw))) {
      const valQ = redondear2(parsearNumero(liquidoRaw));
      if (Math.abs(valQ - liquidoCalc) > 0.05) {
        erroresFila.push(['Líquido Pagable', `Valor (${valQ.toFixed(2)}) no coincide con Total Ingresos - Total Descuentos (${liquidoCalc.toFixed(2)}).`, 'Use la fórmula =L-P o corrija el monto.']);
      }
    }
    if (liquidoCalc < 0) {
      erroresFila.push(['Líquido Pagable', `El líquido pagable es negativo (${liquidoCalc.toFixed(2)}).`, 'Verifique que los descuentos no superen los ingresos.']);
    }

    for (const [campo, detalle, como] of erroresFila) {
      agregarObs(observaciones, r, carnetInfo.completo || carnetRaw, campo, detalle, como, 'FASE_A');
    }
    if (erroresFila.length > 0) filasConError.add(r);

    registros.push({
      filaExcel: r,
      item: registros.length + 1,
      puesto,
      nombreCompleto,
      carnet: carnetInfo.completo || carnetRaw,
      carnetInfo,
      nac,
      fechaNacimiento: fechaNacInfo ? fechaNacInfo.iso : null,
      fechaNacimientoDmy: fechaNacInfo ? fechaNacInfo.dmy : '',
      itemBaja,
      diasTrab: Number.isFinite(diasTrab) ? diasTrab : 0,
      cuentaBancaria,
      haberBasico: redondear2(haberBasico || 0),
      bonoAntiguedad: redondear2(bonoAntiguedad || 0),
      otrosIngresos: redondear2(otrosIngresos || 0),
      totalIngresos: totalIngCalc,
      rcIva: redondear2(rcIvaNum || 0),
      afp: redondear2(afpNum || 0),
      otrosDescuentos: redondear2(otrosDescuentos || 0),
      totalDescuentos: totalDescCalc,
      liquidoPagable: liquidoCalc,
      fechaIngreso: fechaNacInfo ? fechaNacInfo.iso : null,
      fechaIngresoDmy: fechaNacInfo ? fechaNacInfo.dmy : '',
      tiempoEmpresa: itemBaja ? `Ítem ${itemBaja}` : '—',
      valido: erroresFila.length === 0,
    });
  }

  if (registros.length === 0) {
    return {
      fase: 'FASE_A',
      aprobado: false,
      puedeConvalidar: false,
      nombreHoja: ws.name,
      filaEncabezado: headerRow,
      resumen: { total: 0, validos: 0, conObservacion: 1 },
      observaciones: [{
        fase: 'FASE_A',
        fila: headerRow + 1,
        carnet: '—',
        campo: 'Registros',
        detalle: 'No se encontraron trabajadores debajo de la fila de encabezados.',
        comoCorregir: `Complete al menos un trabajador a partir de la Fila ${headerRow + 1}.`,
      }],
      registros: [],
    };
  }

  // Duplicados de Doc. Identificación
  const ocurrencias = new Map();
  for (const reg of registros) {
    const key = reg.carnetInfo.base
      ? `${reg.carnetInfo.base}|${reg.carnetInfo.complemento || ''}`
      : '';
    if (!key) continue;
    if (!ocurrencias.has(key)) ocurrencias.set(key, []);
    ocurrencias.get(key).push(reg.filaExcel);
  }
  for (const reg of registros) {
    const key = reg.carnetInfo.base
      ? `${reg.carnetInfo.base}|${reg.carnetInfo.complemento || ''}`
      : '';
    const filasDup = ocurrencias.get(key);
    if (filasDup && filasDup.length > 1) {
      const otras = filasDup.filter(n => n !== reg.filaExcel);
      reg.valido = false;
      filasConError.add(reg.filaExcel);
      agregarObs(
        observaciones,
        reg.filaExcel,
        reg.carnet,
        'Doc. Identificación',
        `Documento duplicado dentro de la planilla (también aparece en fila(s): ${otras.join(', ')}).`,
        'Elimine la fila repetida o corrija el número de documento.',
        'FASE_A',
      );
    }
  }

  observaciones.sort((a, b) => a.fila - b.fila);
  const conObservacion = filasConError.size;
  return {
    fase: 'FASE_A',
    aprobado: conObservacion === 0,
    puedeConvalidar: false,
    nombreHoja: ws.name,
    filaEncabezado: headerRow,
    resumen: { total: registros.length, validos: registros.length - conObservacion, conObservacion },
    observaciones,
    registros,
  };
}

/**
 * FASE B: Contrastación contra Afiliaciones (BD INTEGRA) usando Doc. Identificación (CARNET).
 */
async function contrastarFaseB(db, empresaId, registros) {
  const numeros = [...new Set(registros.map(r => r.carnetInfo.base).filter(Boolean))];
  const personas = numeros.length > 0
    ? await db.persona.findMany({
      where: { numeroDocumento: { in: numeros } },
      select: {
        id: true,
        numeroDocumento: true,
        complemento: true,
        lugarExpedicion: true,
        nombres: true,
        primerApellido: true,
        segundoApellido: true,
        fechaNacimiento: true,
        afiliaciones: {
          orderBy: [{ fechaFin: { sort: 'asc', nulls: 'first' } }, { id: 'desc' }],
          select: { id: true, empleadorId: true, estado: true },
        },
      },
    })
    : [];

  const mapaPersonas = new Map();
  for (const p of personas) {
    const k = `${limpiar(p.numeroDocumento).toUpperCase()}|${limpiar(p.complemento).toUpperCase()}`;
    if (!mapaPersonas.has(k)) mapaPersonas.set(k, []);
    mapaPersonas.get(k).push(p);
  }

  const observaciones = [];
  const filasConError = new Set();

  for (const reg of registros) {
    const key = `${reg.carnetInfo.base}|${reg.carnetInfo.complemento || ''}`;
    const candidatas = mapaPersonas.get(key) || [];

    if (candidatas.length === 0) {
      reg.valido = false;
      reg.estadoAfiliacion = 'NO_REGISTRADO';
      filasConError.add(reg.filaExcel);
      agregarObs(
        observaciones,
        reg.filaExcel,
        reg.carnet,
        'Doc. Identificación',
        `Carnet ${reg.carnet}: No registrado en Afiliaciones.`,
        'Verifique el número/complemento de carnet o afilie al trabajador en INTEGRA.',
        'FASE_B',
      );
      continue;
    }

    let persona = candidatas[0];
    if (candidatas.length > 1 && reg.carnetInfo.extension) {
      const porExt = candidatas.find(p => limpiar(p.lugarExpedicion).toUpperCase() === reg.carnetInfo.extension);
      if (porExt) persona = porExt;
    }

    const nombreOficial = [persona.primerApellido, persona.segundoApellido, persona.nombres]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
    reg.nombreOficial = nombreOficial;

    const afsEmpresa = persona.afiliaciones.filter(a => a.empleadorId === empresaId);
    const afActiva = afsEmpresa.find(a => ['ACTIVA', 'ACTIVO'].includes(String(a.estado || '').toUpperCase()));

    let tieneErrorFila = false;
    if (afsEmpresa.length === 0) {
      tieneErrorFila = true;
      reg.estadoAfiliacion = 'OTRA_EMPRESA';
      agregarObs(
        observaciones,
        reg.filaExcel,
        reg.carnet,
        'Doc. Identificación',
        `El carnet ${reg.carnet} existe en INTEGRA pero no está afiliado a su empresa.`,
        'Verifique que el trabajador esté afiliado a su número patronal en Afiliaciones.',
        'FASE_B',
      );
    } else if (!afActiva) {
      tieneErrorFila = true;
      const est = afsEmpresa[0]?.estado || 'INACTIVA';
      reg.estadoAfiliacion = est;
      agregarObs(
        observaciones,
        reg.filaExcel,
        reg.carnet,
        'Doc. Identificación',
        `La afiliación para el carnet ${reg.carnet} se encuentra en estado ${est}.`,
        'Regularice la vigencia o reactivación del trabajador en Afiliaciones.',
        'FASE_B',
      );
    } else {
      reg.estadoAfiliacion = 'ACTIVA';
    }

    if (!nombresCoinciden(reg.nombreCompleto, nombreOficial)) {
      tieneErrorFila = true;
      agregarObs(
        observaciones,
        reg.filaExcel,
        reg.carnet,
        'Nombre Completo',
        `No coincide con el titular registrado. Planilla: "${reg.nombreCompleto}" · Afiliaciones: "${nombreOficial}".`,
        'Corrija el nombre completo en su Excel para que coincida con Afiliaciones.',
        'FASE_B',
      );
    }

    if (tieneErrorFila) {
      reg.valido = false;
      filasConError.add(reg.filaExcel);
    } else {
      reg.valido = true;
    }
  }

  observaciones.sort((a, b) => a.fila - b.fila);
  const conObservacion = filasConError.size;
  return {
    fase: 'FASE_B',
    aprobado: conObservacion === 0,
    puedeConvalidar: conObservacion === 0,
    resumen: { total: registros.length, validos: registros.length - conObservacion, conObservacion },
    observaciones,
    registros,
  };
}

async function validarArchivoEnFases(db, empresaId, buffer, nombreArchivo = 'planilla.xlsx') {
  const faseA = await parsearYValidarFaseA(buffer);
  if (!faseA.aprobado) {
    return {
      ...faseA,
      nombreArchivo,
      mensaje: 'Se encontraron errores de estructura, formato o sumas en la Fase A. Corrija las filas señaladas en su Excel y vuelva a subirlo antes de contrastar con Afiliaciones.',
    };
  }
  const faseB = await contrastarFaseB(db, empresaId, faseA.registros);
  return {
    ...faseB,
    nombreHoja: faseA.nombreHoja,
    filaEncabezado: faseA.filaEncabezado,
    nombreArchivo,
    mensaje: faseB.aprobado
      ? 'Planilla SIGEP validada y contrastada con Afiliaciones (0 errores). Ya puede confirmar la convalidación.'
      : 'La planilla pasó la estructura y cálculos (Fase A), pero presenta discrepancias contra Afiliaciones (Fase B). Corrija su Excel y vuelva a subirlo.',
  };
}

async function generarExcelObservaciones({ empresa, nombreArchivo, fase, resumen, observaciones = [] }) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Portal del Empleador — INTEGRA (CSCyRA)';
  wb.created = new Date();

  const ws = wb.addWorksheet('Observaciones', {
    views: [{ state: 'frozen', ySplit: 5 }],
  });
  [13, 18, 24, 50, 48].forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  const estilo = (cell, bg, fg, bold = false, size = 10, align = 'left') => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    cell.font = { bold, color: { argb: fg }, size, name: 'Calibri' };
    cell.alignment = { vertical: 'middle', horizontal: align, wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD5C7B8' } },
      left: { style: 'thin', color: { argb: 'FFD5C7B8' } },
      bottom: { style: 'thin', color: { argb: 'FFD5C7B8' } },
      right: { style: 'thin', color: { argb: 'FFD5C7B8' } },
    };
  };

  ws.mergeCells('A1:E1');
  ws.getCell('A1').value = 'REPORTE DE OBSERVACIONES — PLANILLA MENSUAL DE SUELDOS SIGEP (INTEGRA)';
  estilo(ws.getCell('A1'), 'FF1F3B5C', 'FFFFFFFF', true, 12, 'center');
  ws.getRow(1).height = 28;

  ws.mergeCells('A2:E2');
  const etapaTxt = fase === 'FASE_A' ? 'Fase A: Estructura, formato y sumas' : 'Fase B: Contrastación con Afiliaciones';
  ws.getCell('A2').value = `Empleador: ${empresa?.razonSocial || ''} (${empresa?.numeroPatronal || empresa?.nit || ''})  ·  Archivo: ${nombreArchivo || '—'}  ·  Etapa: ${etapaTxt}`;
  estilo(ws.getCell('A2'), 'FFF8FAFC', 'FF334155', false, 10, 'left');
  ws.getRow(2).height = 22;

  ws.mergeCells('A3:E3');
  ws.getCell('A3').value = `Total registros: ${resumen?.total ?? 0}  |  Válidos: ${resumen?.validos ?? 0}  |  Con observación: ${resumen?.conObservacion ?? observaciones.length}  —  Corrija estas filas en su archivo Excel original y vuelva a subirlo.`;
  estilo(ws.getCell('A3'), 'FFFFF8E1', 'FF9A3412', true, 10, 'left');
  ws.getRow(3).height = 22;

  ws.getRow(4).height = 8;

  ['Fila Excel', 'Carnet / Doc.', 'Campo', 'Detalle del error', 'Cómo corregirlo'].forEach((h, i) => {
    const c = ws.getCell(5, i + 1);
    c.value = h;
    estilo(c, 'FF1F3B5C', 'FFFFFFFF', true, 10, i <= 1 ? 'center' : 'left');
  });
  ws.getRow(5).height = 26;

  observaciones.forEach((obs, idx) => {
    const r = 6 + idx;
    const bg = idx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    [obs.fila, obs.carnet || '—', obs.campo, obs.detalle, obs.comoCorregir].forEach((v, col) => {
      const c = ws.getCell(r, col + 1);
      c.value = v;
      estilo(c, bg, col === 3 ? 'FF991B1B' : 'FF1E293B', col === 0 || col === 2, 10, col <= 1 ? 'center' : 'left');
    });
    ws.getRow(r).height = 36;
  });

  return wb.xlsx.writeBuffer();
}

function generarCodigoConstancia(empresaId, registros) {
  const hash = createHash('sha256')
    .update(`${empresaId}|${registros.map(r => r.carnet).join(',')}|${new Date().toISOString().slice(0, 10)}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();
  return `SIGEP-${empresaId}-${hash}`;
}

module.exports = {
  HOJA_SIGEP,
  ENCABEZADOS_MAQUETA,
  generarPlantillaMaqueta,
  parsearYValidarFaseA,
  contrastarFaseB,
  validarArchivoEnFases,
  generarExcelObservaciones,
  generarCodigoConstancia,
  parsearCarnet,
  nombresCoinciden,
};
