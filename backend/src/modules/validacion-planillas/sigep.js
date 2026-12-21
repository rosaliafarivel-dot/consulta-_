const ExcelJS = require('exceljs');
const { Prisma } = require('.prisma/integra-app-client');
const ApiError = require('../../utils/api-error');

const MESES_NOMBRE = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/**
 * Definición canónica de las 17 columnas SIGEP (A..Q) con alias frecuentes de exportación.
 */
const COLUMNAS_SIGEP = [
  { col: 1, letra: 'A', clave: 'nombreCompleto', etiqueta: 'Nombre Completo', alias: ['nombre completo', 'apellidos y nombres'] },
  { col: 2, letra: 'B', clave: 'docIdentificacion', etiqueta: 'Doc. Identificación', alias: ['doc identificacion', 'doc ident', 'documento identificacion', 'documento identidad', 'documento de identidad', 'doc id'] },
  { col: 3, letra: 'C', clave: 'nac', etiqueta: 'Nac.', alias: ['nac', 'nacionalidad', 'pais nacionalidad'] },
  { col: 4, letra: 'D', clave: 'fechaNacimiento', etiqueta: 'Fecha de Nac.', alias: ['fecha de nac', 'fecha nacimiento', 'fecha nac', 'f nac'] },
  { col: 5, letra: 'E', clave: 'itemBaja', etiqueta: 'Item / Baja', alias: ['item baja', 'item', 'nro item'] },
  { col: 6, letra: 'F', clave: 'diasPagados', etiqueta: 'Días Trab.', alias: ['dias trab', 'dias trabajados', 'dias', 'dias pagados'] },
  { col: 7, letra: 'G', clave: 'nroCuentaBancaria', etiqueta: 'Nro. Cuenta Bancaria', alias: ['nro cuenta bancaria', 'cuenta bancaria', 'nro cuenta', 'numero cuenta bancaria'] },
  { col: 8, letra: 'H', clave: 'cargo', etiqueta: 'Puesto Organiz. / Función (Contratos)', alias: ['puesto organiz funcion contratos', 'puesto organiz funcion', 'puesto organiz', 'puesto funcion', 'cargo', 'funcion'] },
  { col: 9, letra: 'I', clave: 'haberBasico', etiqueta: 'Haber Básico', alias: ['haber basico'] },
  { col: 10, letra: 'J', clave: 'bonoAntiguedad', etiqueta: 'Bono Antigüedad', alias: ['bono antiguedad', 'bono antig'] },
  { col: 11, letra: 'K', clave: 'otrosIngresos', etiqueta: 'Otros Ingresos', alias: ['otros ingresos', 'otros ingr'] },
  { col: 12, letra: 'L', clave: 'totalIngresos', etiqueta: 'Total Ingresos', alias: ['total ingresos'] },
  { col: 13, letra: 'M', clave: 'rcIva', etiqueta: 'RC-IVA', alias: ['rc iva', 'rciva'] },
  { col: 14, letra: 'N', clave: 'afp', etiqueta: 'AFP', alias: ['afp', 'aporte afp', 'gestora'] },
  { col: 15, letra: 'O', clave: 'otrosDescuentos', etiqueta: 'Otros Descuentos', alias: ['otros descuentos', 'otros desc'] },
  { col: 16, letra: 'P', clave: 'totalDescuentos', etiqueta: 'Total Descuentos', alias: ['total descuentos', 'total desc'] },
  { col: 17, letra: 'Q', clave: 'liquidoPagable', etiqueta: 'Líquido Pagable', alias: ['liquido pagable'] },
];

const CAMPOS_NUMERICOS_SIGEP = new Set([
  'diasPagados', 'haberBasico', 'bonoAntiguedad', 'otrosIngresos',
  'totalIngresos', 'rcIva', 'afp', 'otrosDescuentos', 'totalDescuentos', 'liquidoPagable',
]);
const CAMPOS_CALCULO_FORMULA_SIGEP = new Set(['totalIngresos', 'totalDescuentos', 'liquidoPagable']);
const COLUMNAS_MONETARIAS = ['haberBasico', 'bonoAntiguedad', 'otrosIngresos', 'totalIngresos', 'rcIva', 'afp', 'otrosDescuentos', 'totalDescuentos', 'liquidoPagable'];
const LETRA_A_COLUMNA = Object.fromEntries(Array.from({ length: 26 }, (_, i) => [String.fromCharCode(65 + i), i + 1]));
const EXP_SIGEP_HEADER = /(?:estructura\s+prog|periodo\s+de\s+pago|planilla\s+mensual\s+de\s+sueldos|totales\s+por\s+estructura\s+program)/i;

const normalizarEncabezado = valor => String(valor ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^A-Za-z0-9\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase();

const limpiarTexto = valor => String(valor ?? '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const normalizarNombre = valor => limpiarTexto(valor)
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toUpperCase();

function aCentavos(valor) {
  const num = typeof valor === 'string'
    ? Number(valor.replace(/,/g, '').trim())
    : Number(valor);
  if (!Number.isFinite(num)) return null;
  return new Prisma.Decimal(num).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).times(100).toNumber();
}

const deCentavos = centavos => Number((centavos / 100).toFixed(2));
const decimalRedondeado = valor => {
  const c = aCentavos(valor);
  return c === null ? null : deCentavos(c);
};

function enmascararCuentaBancaria(cuenta) {
  const limpia = limpiarTexto(cuenta);
  if (!limpia) return '';
  if (limpia.length <= 4) return '****';
  return '*'.repeat(Math.min(10, limpia.length - 4)) + limpia.slice(-4);
}

/**
 * Parsea números literales de Excel o cadenas con separador decimal/miles.
 * Acepta formato inglés (22,912.00) o europeo (22.912,00) de manera determinística.
 */
function parsearNumeroLiteral(valor) {
  if (valor === null || valor === undefined || valor === '') return { ok: true, valor: 0, presente: false };
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) return { ok: false, motivo: 'no_finito' };
    return { ok: true, valor: decimalRedondeado(valor), presente: true };
  }
  if (typeof valor !== 'string') return { ok: false, motivo: 'objeto_no_soportado' };
  const bruto = valor.replace(/\u00a0/g, ' ').replace(/\s+/g, '').replace(/^Bs\.?/i, '');
  if (!bruto) return { ok: true, valor: 0, presente: false };
  let normalizado = bruto;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)$/.test(bruto)) {
    normalizado = bruto.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(bruto)) {
    normalizado = bruto.replace(/,/g, '');
  } else if (/^-?\d+(,\d{1,4})$/.test(bruto)) {
    normalizado = bruto.replace(',', '.');
  } else {
    normalizado = bruto.replace(/,/g, '');
  }
  if (!/^-?\d+(?:\.\d+)?$/.test(normalizado)) return { ok: false, motivo: 'formato_numerico_invalido' };
  const numero = Number(normalizado);
  if (!Number.isFinite(numero)) return { ok: false, motivo: 'no_finito' };
  return { ok: true, valor: decimalRedondeado(numero), presente: true };
}

function leerTextoCrudoCelda(celda) {
  const v = celda?.value;
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    const d = String(v.getUTCDate()).padStart(2, '0');
    const m = String(v.getUTCMonth() + 1).padStart(2, '0');
    const y = v.getUTCFullYear();
    return `${d}/${m}/${y}`;
  }
  if (typeof v === 'object') {
    if (Array.isArray(v.richText)) return v.richText.map(p => p.text || '').join('');
    if (typeof v.text === 'string') return v.text;
    if (v.result !== undefined && typeof v.result !== 'object') return String(v.result);
    return '';
  }
  return String(v);
}

/**
 * Evaluador aritmético estricto y libre de eval() para fórmulas SIGEP intra-hoja (SUM, +, -, *).
 * Rechaza referencias externas, macros o funciones peligrosas.
 */
function evaluarCeldaNumericaSegura(hoja, fila, col, visitadas = new Set(), profundidad = 0) {
  if (profundidad > 20) return { ok: false, motivo: 'ciclo_formula' };
  const key = `${fila}:${col}`;
  if (visitadas.has(key)) return { ok: false, motivo: 'ciclo_formula' };

  const celda = hoja.getRow(fila).getCell(col);
  const valor = celda?.value;
  if (valor === null || valor === undefined || valor === '') return { ok: true, valor: 0, presente: false, fueFormula: false };
  if (typeof valor === 'number' || typeof valor === 'string') {
    const res = parsearNumeroLiteral(valor);
    return { ...res, fueFormula: false };
  }
  if (typeof valor !== 'object' || typeof valor.formula !== 'string') {
    return { ok: false, motivo: 'objeto_no_soportado', fueFormula: false };
  }

  const formula = valor.formula.trim().replace(/^=/, '');
  if (!formula || formula.length > 300 || /[!"'[\];{}]|(?:HYPERLINK|WEBSERVICE|INDIRECT|OFFSET|EXEC|CMD|CALL)/i.test(formula)) {
    return { ok: false, motivo: 'formula_no_segura', fueFormula: true };
  }

  const siguienteVisitadas = new Set(visitadas);
  siguienteVisitadas.add(key);

  const tokens = tokenizarFormula(formula);
  if (!tokens) return { ok: false, motivo: 'formula_no_soportada', fueFormula: true };

  let pos = 0;
  const ver = () => tokens[pos] || null;
  const consumir = () => tokens[pos++];

  const resolverCelda = ref => {
    const m = /^\$?([A-Z])\$?(\d{1,5})$/.exec(ref.toUpperCase());
    const colRef = m ? LETRA_A_COLUMNA[m[1]] : null;
    const filaRef = m ? Number(m[2]) : null;
    if (!colRef || !Number.isInteger(filaRef) || filaRef < 1 || filaRef > 10000) return null;
    return { fila: filaRef, col: colRef };
  };

  function parsearExpr() {
    let izquierda = parsearTermino();
    if (!izquierda.ok) return izquierda;
    while (ver()?.tipo === 'OP' && (ver().valor === '+' || ver().valor === '-')) {
      const op = consumir().valor;
      const derecha = parsearTermino();
      if (!derecha.ok) return derecha;
      const cIzq = aCentavos(izquierda.valor);
      const cDer = aCentavos(derecha.valor);
      izquierda = { ok: true, valor: deCentavos(op === '+' ? cIzq + cDer : cIzq - cDer) };
    }
    return izquierda;
  }

  function parsearTermino() {
    let izquierda = parsearFactor();
    if (!izquierda.ok) return izquierda;
    while (ver()?.tipo === 'OP' && ver().valor === '*') {
      consumir();
      const derecha = parsearFactor();
      if (!derecha.ok) return derecha;
      const cIzq = new Prisma.Decimal(izquierda.valor);
      izquierda = { ok: true, valor: cIzq.times(derecha.valor).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber() };
    }
    return izquierda;
  }

  function parsearFactor() {
    const t = ver();
    if (!t) return { ok: false, motivo: 'formula_incompleta' };
    if (t.tipo === 'OP' && (t.valor === '+' || t.valor === '-')) {
      consumir();
      const sub = parsearFactor();
      if (!sub.ok) return sub;
      return { ok: true, valor: t.valor === '-' ? -sub.valor : sub.valor };
    }
    if (t.tipo === 'NUM') {
      consumir();
      return { ok: true, valor: Number(t.valor) };
    }
    if (t.tipo === 'REF') {
      consumir();
      const ref = resolverCelda(t.valor);
      if (!ref) return { ok: false, motivo: 'referencia_invalida' };
      return evaluarCeldaNumericaSegura(hoja, ref.fila, ref.col, siguienteVisitadas, profundidad + 1);
    }
    if (t.tipo === 'FUNC' && (t.valor === 'SUM' || t.valor === 'SUMA')) {
      consumir();
      if (consumir()?.tipo !== 'LPAREN') return { ok: false, motivo: 'sintaxis_formula' };
      let totalCentavos = 0;
      while (ver() && ver().tipo !== 'RPAREN') {
        if (ver().tipo === 'REF' && tokens[pos + 1]?.tipo === 'COLON') {
          const inicio = resolverCelda(consumir().valor);
          consumir();
          const finTok = ver();
          if (finTok?.tipo !== 'REF') return { ok: false, motivo: 'rango_invalido' };
          const fin = resolverCelda(consumir().valor);
          if (!inicio || !fin) return { ok: false, motivo: 'rango_invalido' };
          const f1 = Math.min(inicio.fila, fin.fila), f2 = Math.max(inicio.fila, fin.fila);
          const c1 = Math.min(inicio.col, fin.col), c2 = Math.max(inicio.col, fin.col);
          if ((f2 - f1 + 1) * (c2 - c1 + 1) > 10000) return { ok: false, motivo: 'rango_excedido' };
          for (let f = f1; f <= f2; f++) {
            for (let c = c1; c <= c2; c++) {
              const r = evaluarCeldaNumericaSegura(hoja, f, c, siguienteVisitadas, profundidad + 1);
              if (!r.ok) return r;
              totalCentavos += aCentavos(r.valor);
            }
          }
        } else {
          const arg = parsearExpr();
          if (!arg.ok) return arg;
          totalCentavos += aCentavos(arg.valor);
        }
        if (ver()?.tipo === 'COMMA') consumir();
        else if (ver()?.tipo !== 'RPAREN') return { ok: false, motivo: 'sintaxis_formula' };
      }
      if (consumir()?.tipo !== 'RPAREN') return { ok: false, motivo: 'sintaxis_formula' };
      return { ok: true, valor: deCentavos(totalCentavos) };
    }
    if (t.tipo === 'LPAREN') {
      consumir();
      const expr = parsearExpr();
      if (!expr.ok || consumir()?.tipo !== 'RPAREN') return { ok: false, motivo: 'sintaxis_formula' };
      return expr;
    }
    return { ok: false, motivo: 'formula_no_soportada' };
  }

  const evaluada = parsearExpr();
  if (!evaluada.ok || pos !== tokens.length) return { ok: false, motivo: evaluada.motivo || 'sintaxis_formula', fueFormula: true };

  const valorCalculado = decimalRedondeado(evaluada.valor);
  if (valor.result !== undefined && valor.result !== null && typeof valor.result !== 'object') {
    const cache = parsearNumeroLiteral(valor.result);
    if (!cache.ok || Math.abs(aCentavos(cache.valor) - aCentavos(valorCalculado)) > 0) {
      return { ok: false, motivo: 'resultado_cache_inconsistente', fueFormula: true };
    }
  }
  return { ok: true, valor: valorCalculado, presente: true, fueFormula: true };
}

function tokenizarFormula(formula) {
  const tokens = [];
  const exp = /\s*(?:(SUM|SUMA)\b|(\$?[A-Z]\$?\d{1,5})|(\d+(?:\.\d+)?)|([+\-*])|(\()|(\))|(:)|(,))\s*/gi;
  let esperado = 0;
  let m;
  while ((m = exp.exec(formula)) !== null) {
    if (m.index !== esperado) return null;
    esperado = exp.lastIndex;
    if (m[1]) tokens.push({ tipo: 'FUNC', valor: m[1].toUpperCase() });
    else if (m[2]) tokens.push({ tipo: 'REF', valor: m[2] });
    else if (m[3]) tokens.push({ tipo: 'NUM', valor: m[3] });
    else if (m[4]) tokens.push({ tipo: 'OP', valor: m[4] });
    else if (m[5]) tokens.push({ tipo: 'LPAREN', valor: '(' });
    else if (m[6]) tokens.push({ tipo: 'RPAREN', valor: ')' });
    else if (m[7]) tokens.push({ tipo: 'COLON', valor: ':' });
    else if (m[8]) tokens.push({ tipo: 'COMMA', valor: ',' });
  }
  return esperado === formula.length ? tokens : null;
}

/**
 * Localiza en qué fila (1..40) y columnas están las 17 cabeceras SIGEP.
 */
function localizarCabeceraSigep(hoja) {
  const tope = Math.min(hoja.rowCount || 0, 40);
  for (let r = 1; r <= tope; r++) {
    const fila = hoja.findRow(r);
    if (!fila) continue;
    const mapeo = new Map();
    const usados = new Set();
    fila.eachCell({ includeEmpty: false }, (cell, c) => {
      if (c > 30) return;
      const texto = normalizarEncabezado(leerTextoCrudoCelda(cell));
      if (!texto) return;
      for (const spec of COLUMNAS_SIGEP) {
        if (usados.has(spec.clave)) continue;
        if (spec.alias.some(alias => texto === alias || texto.includes(alias))) {
          mapeo.set(spec.clave, c);
          usados.add(spec.clave);
          break;
        }
      }
    });
    if (mapeo.size >= 14 && mapeo.has('nombreCompleto') && mapeo.has('docIdentificacion') && mapeo.has('haberBasico')) {
      return { filaHeader: r, columnas: mapeo };
    }
  }
  return null;
}

function seleccionarHojaSigep(libro) {
  for (const ws of libro.worksheets) {
    if (normalizarEncabezado(ws.name).includes('planilla de sueldos')) {
      const loc = localizarCabeceraSigep(ws);
      if (loc) return { hoja: ws, ...loc };
    }
  }
  for (const ws of libro.worksheets) {
    const loc = localizarCabeceraSigep(ws);
    if (loc) return { hoja: ws, ...loc };
  }
  return null;
}

function esLibroSigep(libro) {
  if (seleccionarHojaSigep(libro)) return true;
  for (const ws of libro.worksheets) {
    for (let r = 1; r <= Math.min(ws.rowCount || 0, 12); r++) {
      const fila = ws.findRow(r);
      if (!fila) continue;
      const partes = [];
      fila.eachCell({ includeEmpty: false }, cell => { partes.push(leerTextoCrudoCelda(cell)); });
      if (EXP_SIGEP_HEADER.test(partes.join(' '))) return true;
    }
  }
  return false;
}

function textoUnicoFila(fila, maxCol = 20) {
  const vistos = new Set();
  const partes = [];
  fila.eachCell({ includeEmpty: false }, (cell, c) => {
    if (c > maxCol) return;
    const val = limpiarTexto(leerTextoCrudoCelda(cell));
    if (!val || vistos.has(val)) return;
    vistos.add(val);
    partes.push(val);
  });
  return partes;
}

function parsearEstructuraProgramatica(texto) {
  const limpio = String(texto || '')
    .replace(/estructura\s+prog(?:\.|ram[aá]tica)?\s*:?/gi, ' ')
    .replace(/act\s*\/\s*fuente\s*\/\s*org\.?\s*:?/gi, ' ');
  const mUe = /\bUE\s*[:=]\s*([^|\n/]+)/i.exec(limpio);
  const mProg = /\bProg(?:rama)?\s*[:=]\s*([^|\n/]+)/i.exec(limpio);
  const mProy = /\bProy(?:ecto)?\s*[:=]\s*([^|\n/]+)/i.exec(limpio);
  const mAct = /\bAct(?:ividad)?\s*[:=]\s*([^|\n/]+)/i.exec(limpio);
  const mFte = /\bFuente\s*[:=]\s*([^|\n/]+)/i.exec(limpio);
  const mOrg = /\bOrg(?:anismo)?\s*[:=]\s*([^|\n/]+)/i.exec(limpio);
  if (!mUe && !mProg && !mProy && !mAct && !mFte && !mOrg) return null;
  const obj = {
    ue: mUe ? limpiarTexto(mUe[1]) : '',
    programa: mProg ? limpiarTexto(mProg[1]) : '',
    proyecto: mProy ? limpiarTexto(mProy[1]) : '',
    actividad: mAct ? limpiarTexto(mAct[1]) : '',
    fuente: mFte ? limpiarTexto(mFte[1]) : '',
    organismo: mOrg ? limpiarTexto(mOrg[1]) : '',
  };
  obj.resumen = [
    obj.ue && `UE: ${obj.ue}`,
    obj.programa && `Programa: ${obj.programa}`,
    obj.proyecto && `Proyecto: ${obj.proyecto}`,
    obj.actividad && `Actividad: ${obj.actividad}`,
    obj.fuente && `Fuente: ${obj.fuente}`,
    obj.organismo && `Organismo: ${obj.organismo}`,
  ].filter(Boolean).join(' | ');
  return obj;
}

function extraerMetadatosCabecera(hoja, filaHeader) {
  const meta = {
    formato: 'SIGEP',
    institucion: '',
    titulo: '',
    urh: '',
    mesTexto: '',
    mesNumero: null,
    gestion: null,
    nroPlanilla: '',
    tipoPlanilla: '',
    estadoOrigen: '',
    entidades: '',
    urhRango: '',
    periodoPago: '',
    modalidad: '',
    fechaImpresion: '',
    fechaElaboracion: '',
    usuarioOrigen: '',
    ambiente: '',
    reporte: '',
    estructuraProgramatica: null,
    firmaDigitalVerificada: false,
    avisoEstadoOrigen: '',
  };

  for (let r = 1; r < filaHeader; r++) {
    const fila = hoja.getRow(r);
    const partes = textoUnicoFila(fila, 20);
    if (!partes.length) continue;
    const linea = partes.join(' | ');

    if (!meta.institucion && partes.length === 1 && !/planilla|mes:|urh:|entidades:|ue:/i.test(linea)) {
      meta.institucion = partes[0];
    }
    const urhMatch = /PLANILLA\s+MENSUAL\s+DE\s+SUELDOS\s*(?:[-–|]\s*(.+))?/i.exec(linea);
    if (urhMatch && !meta.titulo) {
      meta.titulo = 'PLANILLA MENSUAL DE SUELDOS';
      if (urhMatch[1]) meta.urh = limpiarTexto(urhMatch[1]);
    }
    const mesM = /\bMes\s*:\s*([A-Za-záéíóúñÁÉÍÓÚÑ]+)/i.exec(linea);
    if (mesM) {
      meta.mesTexto = limpiarTexto(mesM[1]);
      const idxMes = MESES_NOMBRE.indexOf(normalizarEncabezado(meta.mesTexto));
      if (idxMes >= 0) meta.mesNumero = idxMes + 1;
    }
    const gestM = /\bGesti[oó]n\s*:\s*(\d{4})/i.exec(linea);
    if (gestM) meta.gestion = Number(gestM[1]);
    const nroM = /\bPlanilla\s*N[°ºo.]*\s*:\s*([^|\n]+)/i.exec(linea);
    if (nroM) meta.nroPlanilla = limpiarTexto(nroM[1]);
    const tipoM = /\bTipo\s*:\s*([^|\n]+)/i.exec(linea);
    if (tipoM) meta.tipoPlanilla = limpiarTexto(tipoM[1]);
    const estM = /\bEstado\s*:\s*([^|\n]+)/i.exec(linea);
    if (estM) meta.estadoOrigen = limpiarTexto(estM[1]);

    // Pares etiqueta -> valor en celdas horizontales
    for (let i = 0; i < partes.length; i++) {
      const k = normalizarEncabezado(partes[i]);
      const sig = partes[i + 1] || '';
      if (k === 'entidades' && sig) meta.entidades = sig;
      else if (k === 'urh' && sig) meta.urhRango = sig;
      else if (k === 'periodo de pago' && sig) meta.periodoPago = sig;
      else if (k === 'modalidad' && sig) meta.modalidad = sig;
      else if (k === 'fecha impresion' && sig) meta.fechaImpresion = sig;
      else if (k === 'fecha elaboracion' && sig) meta.fechaElaboracion = sig;
      else if (k === 'usuario' && sig) meta.usuarioOrigen = sig;
      else if (k.includes('ambiente') && sig) {
        const [amb, rep] = sig.split('/').map(limpiarTexto);
        meta.ambiente = amb || '';
        meta.reporte = rep || '';
      }
    }

    const estruc = parsearEstructuraProgramatica(linea);
    if (estruc) meta.estructuraProgramatica = estruc;
  }

  if (meta.estadoOrigen && /firmado/i.test(meta.estadoOrigen)) {
    meta.avisoEstadoOrigen = 'El rótulo "Estado: FIRMADO" proviene del archivo Excel origen y no constituye firma electrónica verificada ni aprobación de CSCyRA.';
  }
  return meta;
}

/**
 * Descompone el campo Doc. Identificación preservando ceros a la izquierda y extrayendo complemento si aplica.
 */
function descomponerDocumentoSigep(rawValor) {
  if (rawValor === null || rawValor === undefined || rawValor === '') {
    return { valido: false, numeroDocumento: '', complemento: '', textoOriginal: '' };
  }
  if (typeof rawValor === 'number') {
    if (!Number.isInteger(rawValor) || rawValor <= 0) {
      return { valido: false, numeroDocumento: rawValor, complemento: '', textoOriginal: String(rawValor) };
    }
    return { valido: true, numeroDocumento: String(rawValor), complemento: '', textoOriginal: String(rawValor), esNumerico: true };
  }
  if (typeof rawValor !== 'string') {
    return { valido: false, numeroDocumento: '', complemento: '', textoOriginal: '' };
  }
  const limpio = limpiarTexto(rawValor).replace(/\s+(LP|CB|SC|OR|PT|TJ|CH|BE|PD)$/i, '');
  if (!limpio) return { valido: false, numeroDocumento: '', complemento: '', textoOriginal: '' };

  // Formato con complemento separado por guión, p. ej. 4371343-1A (excluye prefijos E-12345 de extranjeros)
  const mComp = /^([0-9A-Za-z]{4,14})-([0-9A-Za-z]{1,4})$/.exec(limpio);
  if (mComp && mComp[1].toUpperCase() !== 'E') {
    return { valido: true, numeroDocumento: mComp[1], complemento: mComp[2].toUpperCase(), textoOriginal: limpio };
  }
  return { valido: true, numeroDocumento: limpio, complemento: '', textoOriginal: limpio };
}

function clasificarFilaEspecial(fila, maxCol) {
  const textos = textoUnicoFila(fila, maxCol);
  if (!textos.length) return { tipo: 'VACIA' };
  const completo = textos.join(' ');
  const norm = normalizarEncabezado(completo);

  if (/totales\s+por\s+estructura\s+programatica/i.test(norm)) return { tipo: 'SUBTOTAL_PROGRAMATICO', texto: completo };
  if (/^totales\b/i.test(norm)) return { tipo: 'TOTAL_GENERAL', texto: completo };
  const mFunc = /total\s+funcionarios\s*:?\s*(\d+)/i.exec(completo);
  if (mFunc) return { tipo: 'TOTAL_FUNCIONARIOS', cantidad: Number(mFunc[1]), texto: completo };
  if (/^sello\s*:/i.test(completo) || /^nota\s*:/i.test(completo) || /^firma/i.test(norm)) return { tipo: 'PIE_FIRMA', texto: completo };
  const estruc = parsearEstructuraProgramatica(completo);
  const tieneMontos = /\b\d[\d,]*\.\d{2}\b/.test(completo);
  if (estruc && !tieneMontos && textos.length <= 6) return { tipo: 'ESTRUCTURA', estructura: estruc };
  return { tipo: 'DATOS', textos };
}

function leerFilaResumenNumerica(hoja, filaIdx, columnas) {
  const resumen = {};
  for (const campo of COLUMNAS_MONETARIAS) {
    const col = columnas.get(campo);
    if (!col) continue;
    const res = evaluarCeldaNumericaSegura(hoja, filaIdx, col);
    if (res.ok && res.presente) resumen[campo] = res.valor;
  }
  return resumen;
}

function verificarTotalesDeclarados(totalesCalculados, totalesArchivo, etiqueta, observaciones) {
  if (!totalesArchivo) return;
  for (const campo of COLUMNAS_MONETARIAS) {
    if (totalesArchivo[campo] === undefined) continue;
    const cArchivo = aCentavos(totalesArchivo[campo]);
    const cCalc = aCentavos(totalesCalculados[campo] ?? 0);
    if (Math.abs(cArchivo - cCalc) > 0) {
      const col = COLUMNAS_SIGEP.find(s => s.clave === campo);
      observaciones.push({
        codigo: 'TOTALES_PLANILLA_INCONSISTENTES',
        etiqueta: col?.etiqueta || campo,
        celda: etiqueta,
        detalle: `El total declarado en "${etiqueta}" para ${col?.etiqueta || campo} (${totalesArchivo[campo].toFixed(2)}) no coincide con la suma recalculada (${deCentavos(cCalc).toFixed(2)}).`,
        accion: 'Verifique las sumas y fórmulas de la planilla Excel antes de volver a cargarla.',
      });
    }
  }
}

function validarPeriodoCabecera(meta, periodoEsperado, observaciones) {
  if (!periodoEsperado) return;
  const [gestEsp, mesEsp] = String(periodoEsperado).split('-').map(Number);
  if (meta.gestion && meta.gestion !== gestEsp) {
    observaciones.push({
      codigo: 'PERIODO_INCOMPATIBLE',
      etiqueta: 'Gestión en cabecera SIGEP',
      celda: 'Cabecera',
      detalle: `La planilla declara gestión ${meta.gestion}, pero intenta convalidar el período ${periodoEsperado}.`,
      accion: 'Seleccione el período correcto o cargue la planilla correspondiente al período elegido.',
    });
    return;
  }
  if (meta.mesNumero && meta.mesNumero !== mesEsp) {
    observaciones.push({
      codigo: 'PERIODO_INCOMPATIBLE',
      etiqueta: 'Mes en cabecera SIGEP',
      celda: 'Cabecera',
      detalle: `La planilla declara mes ${meta.mesTexto} (${String(meta.mesNumero).padStart(2, '0')}), distinto al período ${periodoEsperado}.`,
      accion: 'Seleccione el período correcto o cargue la planilla correspondiente al período elegido.',
    });
    return;
  }
  const mRango = /(\d{2})\/(\d{2})\/(\d{4})/g;
  const fechas = [...String(meta.periodoPago || '').matchAll(mRango)];
  if (fechas.length) {
    const [, , m1, y1] = fechas[0];
    if (Number(y1) !== gestEsp || Number(m1) !== mesEsp) {
      observaciones.push({
        codigo: 'PERIODO_INCOMPATIBLE',
        etiqueta: 'Período de pago SIGEP',
        celda: 'Cabecera',
        detalle: `El período de pago (${meta.periodoPago}) no corresponde al período ${periodoEsperado}.`,
        accion: 'Verifique el rango de fechas de pago en la cabecera SIGEP.',
      });
    }
  }
}

/**
 * Lee, analiza y valida estructural y aritméticamente una planilla SIGEP de 17 columnas.
 */
function leerArchivoSigep(libro, { maxFilas = 5000, periodo = null } = {}) {
  const encontrado = seleccionarHojaSigep(libro);
  if (!encontrado) {
    throw new ApiError(400, 'cabecera_invalida', 'No se identificaron las 17 columnas del formato SIGEP en "Planilla de Sueldos".');
  }
  const { hoja, filaHeader, columnas } = encontrado;
  const faltantes = ['nombreCompleto', 'docIdentificacion', 'diasPagados', 'haberBasico']
    .filter(c => !columnas.has(c))
    .map(c => COLUMNAS_SIGEP.find(s => s.clave === c)?.etiqueta || c);
  if (faltantes.length) {
    throw new ApiError(400, 'cabecera_invalida', `Faltan columnas obligatorias del formato SIGEP: ${faltantes.join(', ')}.`);
  }

  const metadatos = extraerMetadatosCabecera(hoja, filaHeader);
  const observacionesPlanilla = [];
  validarPeriodoCabecera(metadatos, periodo, observacionesPlanilla);

  let estructuraActual = metadatos.estructuraProgramatica || { resumen: '' };
  const estructurasVistas = new Set(estructuraActual.resumen ? [estructuraActual.resumen] : []);
  const filas = [];
  const acumuladorGrupo = {};
  const totalesCalculados = {};
  for (const c of COLUMNAS_MONETARIAS) { acumuladorGrupo[c] = 0; totalesCalculados[c] = 0; }

  let resumenGeneralArchivo = null;
  let totalFuncionariosDeclarado = null;
  let finTablaAlcanzado = false;

  const maxCol = Math.max(...columnas.values(), 17);
  hoja.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber <= filaHeader) return;
    const clas = clasificarFilaEspecial(row, maxCol);
    if (clas.tipo === 'VACIA') return;
    if (clas.tipo === 'ESTRUCTURA') {
      estructuraActual = clas.estructura;
      estructurasVistas.add(clas.estructura.resumen);
      return;
    }
    if (clas.tipo === 'SUBTOTAL_PROGRAMATICO') {
      const subtotalArchivo = leerFilaResumenNumerica(hoja, rowNumber, columnas);
      verificarTotalesDeclarados(acumuladorGrupo, subtotalArchivo, `Fila ${rowNumber} · Totales por Estructura Programática`, observacionesPlanilla);
      for (const c of COLUMNAS_MONETARIAS) acumuladorGrupo[c] = 0;
      return;
    }
    if (clas.tipo === 'TOTAL_GENERAL') {
      resumenGeneralArchivo = leerFilaResumenNumerica(hoja, rowNumber, columnas);
      finTablaAlcanzado = true;
      return;
    }
    if (clas.tipo === 'TOTAL_FUNCIONARIOS') {
      totalFuncionariosDeclarado = clas.cantidad;
      finTablaAlcanzado = true;
      return;
    }
    if (clas.tipo === 'PIE_FIRMA' || finTablaAlcanzado) return;

    if (filas.length >= maxFilas) {
      throw new ApiError(400, 'demasiadas_filas', `El archivo supera el límite de ${maxFilas} filas por planilla.`);
    }

    const colDe = clave => columnas.get(clave);
    const celdas = {};
    const invalidas = [];
    const erroresAritmeticos = [];

    for (const [clave, colIdx] of columnas.entries()) {
      celdas[clave] = row.getCell(colIdx).address;
    }

    const rawDoc = colDe('docIdentificacion') ? row.getCell(colDe('docIdentificacion')).value : null;
    const doc = descomponerDocumentoSigep(rawDoc);
    const nombreCompleto = limpiarTexto(leerTextoCrudoCelda(row.getCell(colDe('nombreCompleto'))));
    const nac = colDe('nac') ? limpiarTexto(leerTextoCrudoCelda(row.getCell(colDe('nac')))) : 'BO';
    const fechaNacimiento = colDe('fechaNacimiento') ? limpiarTexto(leerTextoCrudoCelda(row.getCell(colDe('fechaNacimiento')))) : '';
    const itemBaja = colDe('itemBaja') ? limpiarTexto(leerTextoCrudoCelda(row.getCell(colDe('itemBaja')))) : '';
    const cuentaRaw = colDe('nroCuentaBancaria') ? limpiarTexto(leerTextoCrudoCelda(row.getCell(colDe('nroCuentaBancaria')))) : '';
    const cargo = colDe('cargo') ? limpiarTexto(leerTextoCrudoCelda(row.getCell(colDe('cargo')))) : '';

    const datosNumericos = {};
    const presentes = {};
    for (const campo of CAMPOS_NUMERICOS_SIGEP) {
      const colIdx = colDe(campo);
      if (!colIdx) {
        datosNumericos[campo] = 0;
        presentes[campo] = false;
        continue;
      }
      const celda = row.getCell(colIdx);
      if (CAMPOS_CALCULO_FORMULA_SIGEP.has(campo)) {
        const res = evaluarCeldaNumericaSegura(hoja, rowNumber, colIdx);
        if (!res.ok) {
          invalidas.push(campo);
          datosNumericos[campo] = null;
          presentes[campo] = true;
        } else {
          datosNumericos[campo] = res.valor;
          presentes[campo] = res.presente;
        }
      } else {
        const esFormula = typeof celda.value === 'object' && celda.value !== null && typeof celda.value.formula === 'string';
        const res = esFormula ? { ok: false } : parsearNumeroLiteral(celda.value);
        if (!res.ok) {
          invalidas.push(campo);
          datosNumericos[campo] = null;
          presentes[campo] = true;
        } else {
          datosNumericos[campo] = res.valor;
          presentes[campo] = res.presente;
        }
      }
    }

    const hb = datosNumericos.haberBasico;
    const bAnt = datosNumericos.bonoAntiguedad ?? 0;
    const oIng = datosNumericos.otrosIngresos ?? 0;
    const rcIva = datosNumericos.rcIva ?? 0;
    const afp = datosNumericos.afp ?? 0;
    const oDesc = datosNumericos.otrosDescuentos ?? 0;

    const totalIngresosCalc = hb === null ? null : deCentavos(aCentavos(hb) + aCentavos(bAnt) + aCentavos(oIng));
    const totalDescuentosCalc = deCentavos(aCentavos(rcIva) + aCentavos(afp) + aCentavos(oDesc));
    const liquidoPagableCalc = totalIngresosCalc === null ? null : deCentavos(aCentavos(totalIngresosCalc) - aCentavos(totalDescuentosCalc));

    if (presentes.totalIngresos && datosNumericos.totalIngresos !== null && totalIngresosCalc !== null &&
      Math.abs(aCentavos(datosNumericos.totalIngresos) - aCentavos(totalIngresosCalc)) > 0) {
      erroresAritmeticos.push({
        campo: 'totalIngresos',
        detalle: `Total Ingresos (${datosNumericos.totalIngresos.toFixed(2)}) no coincide con Haber Básico + Bono Antigüedad + Otros Ingresos (${totalIngresosCalc.toFixed(2)}).`,
      });
    }
    if (presentes.totalDescuentos && datosNumericos.totalDescuentos !== null &&
      Math.abs(aCentavos(datosNumericos.totalDescuentos) - aCentavos(totalDescuentosCalc)) > 0) {
      erroresAritmeticos.push({
        campo: 'totalDescuentos',
        detalle: `Total Descuentos (${datosNumericos.totalDescuentos.toFixed(2)}) no coincide con RC-IVA + AFP + Otros Descuentos (${totalDescuentosCalc.toFixed(2)}).`,
      });
    }
    if (presentes.liquidoPagable && datosNumericos.liquidoPagable !== null && liquidoPagableCalc !== null &&
      Math.abs(aCentavos(datosNumericos.liquidoPagable) - aCentavos(liquidoPagableCalc)) > 0) {
      erroresAritmeticos.push({
        campo: 'liquidoPagable',
        detalle: `Líquido Pagable (${datosNumericos.liquidoPagable.toFixed(2)}) no coincide con Total Ingresos - Total Descuentos (${liquidoPagableCalc.toFixed(2)}).`,
      });
    }
    if (liquidoPagableCalc !== null && liquidoPagableCalc < 0) {
      erroresAritmeticos.push({
        campo: 'liquidoPagable',
        detalle: `Líquido Pagable negativo (${liquidoPagableCalc.toFixed(2)}): los descuentos superan los ingresos.`,
      });
    }

    const datosFila = {
      formato: 'SIGEP',
      tipoDocumento: 'CI',
      numeroDocumento: doc.numeroDocumento,
      complemento: doc.complemento,
      documentoOriginal: doc.textoOriginal,
      documentoInvalidoExcel: typeof rawDoc === 'number' && !doc.valido,
      nombreCompleto,
      nombres: nombreCompleto,
      primerApellido: '',
      segundoApellido: '',
      nac: nac || 'BO',
      nacionalidad: nac || 'BO',
      fechaNacimiento,
      itemBaja,
      diasPagados: datosNumericos.diasPagados,
      cuentaBancariaEnmascarada: enmascararCuentaBancaria(cuentaRaw),
      tieneCuentaBancaria: Boolean(cuentaRaw),
      cargo,
      haberBasico: hb,
      bonoAntiguedad: bAnt,
      bonoProduccion: 0,
      subsidioFrontera: 0,
      trabajoExtraordinario: 0,
      pagoDominical: 0,
      otrosBonos: oIng,
      otrosIngresos: oIng,
      totalIngresos: totalIngresosCalc ?? 0,
      rcIva,
      afp,
      otrosDescuentos: oDesc,
      totalDescuentos: totalDescuentosCalc,
      liquidoPagable: liquidoPagableCalc ?? 0,
      estructuraProgramatica: estructuraActual?.resumen || '',
      erroresAritmeticos,
    };

    const filaObj = {
      id: `fila-${rowNumber}`,
      hoja: hoja.name,
      fila: rowNumber,
      celdas,
      datos: datosFila,
      invalidas,
    };
    filas.push(filaObj);

    if (!invalidas.length) {
      for (const c of COLUMNAS_MONETARIAS) {
        const val = datosFila[c] ?? 0;
        acumuladorGrupo[c] = deCentavos(aCentavos(acumuladorGrupo[c]) + aCentavos(val));
        totalesCalculados[c] = deCentavos(aCentavos(totalesCalculados[c]) + aCentavos(val));
      }
    }
  });

  if (resumenGeneralArchivo) {
    verificarTotalesDeclarados(totalesCalculados, resumenGeneralArchivo, 'Totales generales del archivo', observacionesPlanilla);
  }
  if (totalFuncionariosDeclarado !== null && totalFuncionariosDeclarado !== filas.length) {
    observacionesPlanilla.push({
      codigo: 'FUNCIONARIOS_INCONSISTENTES',
      etiqueta: 'Total Funcionarios',
      celda: 'Pie de planilla',
      detalle: `El archivo declara "Total Funcionarios: ${totalFuncionariosDeclarado}", pero contiene ${filas.length} registro(s) de trabajadores.`,
      accion: 'Verifique que la cantidad de filas coincida exactamente con Total Funcionarios.',
    });
  }

  return {
    formato: 'SIGEP',
    filas,
    metadatos: {
      ...metadatos,
      estructurasProgramaticas: [...estructurasVistas],
      totalesCalculados,
      resumenArchivo: resumenGeneralArchivo,
      totalFuncionariosCalculado: filas.length,
      totalFuncionariosDeclarado,
      observacionesPlanilla,
    },
  };
}

/**
 * Compara el campo único "Nombre Completo" SIGEP contra Afiliaciones aceptando orden
 * "PRIMER_APELLIDO SEGUNDO_APELLIDO NOMBRES" y "NOMBRES PRIMER_APELLIDO SEGUNDO_APELLIDO".
 */
function compararNombreSigep(nombreDeclarado, identidad, levenshteinFn) {
  const decl = normalizarNombre(nombreDeclarado);
  const ordenApellidos = normalizarNombre([identidad.primerApellido, identidad.segundoApellido, identidad.nombres].filter(Boolean).join(' '));
  const ordenNombres = normalizarNombre([identidad.nombres, identidad.primerApellido, identidad.segundoApellido].filter(Boolean).join(' '));
  const sinSegundoApellidos = normalizarNombre([identidad.primerApellido, identidad.nombres].filter(Boolean).join(' '));
  const sinSegundoNombres = normalizarNombre([identidad.nombres, identidad.primerApellido].filter(Boolean).join(' '));
  const candidatos = [ordenApellidos, ordenNombres, sinSegundoApellidos, sinSegundoNombres].filter(Boolean);

  if (candidatos.includes(decl)) return { coincide: true, cercano: false, oficial: ordenApellidos || ordenNombres };

  const distanciaMinima = Math.min(...candidatos.map(c => levenshteinFn(decl, c)));
  return {
    coincide: false,
    cercano: decl.length > 3 && distanciaMinima <= 2,
    oficial: ordenApellidos || ordenNombres,
  };
}

function periodoTextoMes(periodo) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo || '')) return { mesNombre: 'Período', gestion: new Date().getFullYear(), inicio: '', fin: '' };
  const [g, m] = periodo.split('-').map(Number);
  const mesNombre = MESES_NOMBRE[m - 1];
  const ultimoDia = new Date(Date.UTC(g, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  return {
    mesNombre: mesNombre.charAt(0).toUpperCase() + mesNombre.slice(1),
    gestion: g,
    inicio: `01/${mm}/${g}`,
    fin: `${String(ultimoDia).padStart(2, '0')}/${mm}/${g}`,
  };
}

/**
 * Genera el Excel SIGEP (plantilla de trabajo o planilla convalidada) manteniendo la distribución visual oficial.
 */
async function generarExcelSigep({ empresa = {}, periodo = '', filas = [], metadatos = {}, modo = 'PLANTILLA' } = {}) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Planilla de Sueldos');
  const p = periodoTextoMes(periodo);
  const esConvalidada = modo === 'CONVALIDADA';
  const institucion = String(metadatos.institucion || empresa.razonSocial || 'ENTIDAD PÚBLICA').toUpperCase();
  const urh = String(metadatos.urh || (empresa.numeroPatronal ? `N° PATRONAL ${empresa.numeroPatronal}` : 'UNIDAD DE RECURSOS HUMANOS')).toUpperCase();
  const estadoCabecera = esConvalidada ? 'CONVALIDADA EN INTEGRA' : 'PLANTILLA DE TRABAJO SIGEP (SIN FIRMA)';
  const modal = metadatos.modalidad || 'PERSONAL DE PLANTA';
  const estrucResumen = metadatos.estructuraProgramatica?.resumen || 'UE: 1 | Prog: 0 | Proy: 0 | Act: 1 | Fuente: 10 | Org: 111';

  const anchos = [32, 14, 7, 13, 12, 8, 19, 32, 13, 13, 13, 14, 11, 13, 13, 14, 15];
  anchos.forEach((w, i) => { hoja.getColumn(i + 1).width = w; });

  const borde = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };
  const estiloInfo = { font: { name: 'Calibri', size: 9, color: { argb: 'FF1E293B' } }, alignment: { vertical: 'middle' }, fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }, border: borde };
  const estiloEtiqueta = { ...estiloInfo, font: { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF1F3B5C' } } };

  hoja.mergeCells('A1:Q1');
  hoja.getCell('A1').value = institucion;
  hoja.getCell('A1').font = { name: 'Calibri', size: 12, bold: true, color: { argb: 'FF1F3B5C' } };
  hoja.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

  hoja.mergeCells('A2:Q2');
  hoja.getCell('A2').value = `PLANILLA MENSUAL DE SUELDOS - ${urh}`;
  hoja.getCell('A2').font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF0F172A' } };
  hoja.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' };

  hoja.mergeCells('A3:Q3');
  hoja.getCell('A3').value = `Mes: ${metadatos.mesTexto || p.mesNombre} | Gestión: ${metadatos.gestion || p.gestion} | Planilla N°: ${metadatos.nroPlanilla || 'BORRADOR'} | Tipo: ${metadatos.tipoPlanilla || 'Ordinaria'} | Estado: ${estadoCabecera}`;
  hoja.getCell('A3').font = { name: 'Calibri', size: 9.5, color: { argb: 'FF334155' } };
  hoja.getCell('A3').alignment = { horizontal: 'center', vertical: 'middle' };

  const bloques = [
    [5, [['A5:B5', 'Entidades:', true], ['C5:D5', metadatos.entidades || (empresa.numeroPatronal ? `Patronal ${empresa.numeroPatronal}` : 'Según registro'), false], ['E5:F5', 'Periodo de Pago:', true], ['G5:I5', metadatos.periodoPago || (p.inicio ? `Del ${p.inicio} Al ${p.fin}` : 'Período declarado'), false], ['J5:K5', 'Modalidad:', true], ['L5:M5', modal, false], ['N5:O5', 'Fecha Impresión:', true], ['P5:Q5', metadatos.fechaImpresion || new Date().toISOString().slice(0, 10), false]]],
    [6, [['A6:B6', 'URH:', true], ['C6:D6', metadatos.urhRango || 'Según entidad', false], ['E6:F6', 'Fecha Elaboración:', true], ['G6:I6', metadatos.fechaElaboracion || new Date().toISOString().slice(0, 10), false], ['J6:K6', 'Usuario:', true], ['L6:M6', metadatos.usuarioOrigen || empresa.numeroPatronal || 'PORTAL_CSC', false], ['N6:O6', 'Ambiente / Reporte:', true], ['P6:Q6', esConvalidada ? 'INTEGRA / CONVALIDADO' : 'PLANTILLA / SIGEP_CSC', false]]],
    [7, [['A7:B7', 'Estructura Prog.:', true], ['C7:I7', estrucResumen, false], ['J7:K7', 'Sello 1 (Ref.):', true], ['L7:M7', 'CSCyRA · Cotizaciones', false], ['N7:O7', 'Sello 2 (Ref.):', true], ['P7:Q7', `${empresa.razonSocial || 'Entidad Empleadora'} RR.HH.`, false]]],
  ];
  for (const [, celdas] of bloques) {
    for (const [rango, valor, esLabel] of celdas) {
      hoja.mergeCells(rango);
      const inicio = rango.split(':')[0];
      const cell = hoja.getCell(inicio);
      cell.value = valor;
      Object.assign(cell, esLabel ? estiloEtiqueta : estiloInfo);
    }
  }

  const filaHeader = 9;
  const rowHeader = hoja.getRow(filaHeader);
  rowHeader.height = 28;
  for (const col of COLUMNAS_SIGEP) {
    const c = rowHeader.getCell(col.col);
    c.value = col.etiqueta;
    c.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3B5C' } };
    c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    c.border = borde;
  }

  const filasSalida = filas.length ? filas : [
    {
      nombreCompleto: 'APELLIDO_PATERNO APELLIDO_MATERNO NOMBRES',
      documentoOriginal: '0000000',
      nac: 'BO',
      fechaNacimiento: '01/01/1990',
      itemBaja: '1',
      diasPagados: 30,
      cuentaBancariaEnmascarada: '',
      cargo: 'CARGO SEGUN CONTRATO',
      haberBasico: 0,
      bonoAntiguedad: 0,
      otrosIngresos: 0,
      rcIva: 0,
      afp: 0,
      otrosDescuentos: 0,
    },
  ];

  const inicioDatos = filaHeader + 1;
  filasSalida.forEach((f, idx) => {
    const n = inicioDatos + idx;
    const row = hoja.getRow(n);
    const fondo = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    const d = f.datos || f;
    const valores = [
      d.nombreCompleto || d.apellidosNombres || [d.primerApellido, d.segundoApellido, d.nombres].filter(Boolean).join(' '),
      String(d.documentoOriginal || [d.numeroDocumento, d.complemento].filter(Boolean).join('-')),
      d.nac || d.nacionalidad || 'BO',
      d.fechaNacimiento || '',
      d.itemBaja || '',
      Number(d.diasPagados ?? 30),
      d.cuentaBancariaEnmascarada || '',
      d.cargo || '',
      Number(d.haberBasico ?? 0),
      Number(d.bonoAntiguedad ?? 0),
      Number(d.otrosIngresos ?? d.otrosBonos ?? 0),
      { formula: `SUM(I${n}:K${n})` },
      Number(d.rcIva ?? 0),
      Number(d.afp ?? 0),
      Number(d.otrosDescuentos ?? 0),
      { formula: `SUM(M${n}:O${n})` },
      { formula: `L${n}-P${n}` },
    ];
    valores.forEach((v, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = v;
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fondo } };
      cell.font = { name: 'Calibri', size: 9, color: { argb: 'FF0F172A' } };
      cell.border = borde;
      if (colIdx >= 8) {
        cell.numFmt = '#,##0.00';
        cell.alignment = { horizontal: 'right', vertical: 'middle' };
      } else if (colIdx === 2 || colIdx === 3 || colIdx === 5) {
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.alignment = { horizontal: 'left', vertical: 'middle' };
      }
    });
  });

  const finDatos = inicioDatos + filasSalida.length - 1;
  for (const [offset, etiqueta] of [[0, 'Totales por Estructura Programática:'], [1, 'Totales:']]) {
    const r = finDatos + 1 + offset;
    hoja.mergeCells(`A${r}:H${r}`);
    const cellLabel = hoja.getCell(`A${r}`);
    cellLabel.value = etiqueta;
    cellLabel.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF1F3B5C' } };
    cellLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
    cellLabel.border = borde;
    for (let c = 9; c <= 17; c++) {
      const colLetra = COLUMNAS_SIGEP[c - 1].letra;
      const cell = hoja.getRow(r).getCell(c);
      cell.value = { formula: `SUM(${colLetra}${inicioDatos}:${colLetra}${finDatos})` };
      cell.numFmt = '#,##0.00';
      cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDF2F7' } };
      cell.alignment = { horizontal: 'right', vertical: 'middle' };
      cell.border = borde;
    }
  }

  const rCount = finDatos + 4;
  hoja.mergeCells(`A${rCount}:Q${rCount}`);
  hoja.getCell(`A${rCount}`).value = `Total Funcionarios: ${filas.length}`;
  hoja.getCell(`A${rCount}`).font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1F3B5C' } };

  return Buffer.from(await libro.xlsx.writeBuffer());
}

module.exports = {
  COLUMNAS_SIGEP,
  esLibroSigep,
  leerArchivoSigep,
  compararNombreSigep,
  generarExcelSigep,
  enmascararCuentaBancaria,
  aCentavos,
  deCentavos,
};
