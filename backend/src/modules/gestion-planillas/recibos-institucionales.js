const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { Prisma } = require('.prisma/integra-app-client');
const { falla } = require('./reglas');
const pagadores = require('./representante-pagador');
const { capturar, enLetras } = require('./af06-datos');
const registro = require('../trazabilidad-documental/documentos.service');
const { jwtSecret } = require('../../config/env');

const tipos = {
  RECIBO_INGRESO_OFICIAL: 'Recibo de Ingreso Oficial',
  RECIBO_PAGO_APORTES: 'Recibo de Pago de Aportes',
};
const aplica = d => d.envioId?.startsWith('PORTAL:') === true;
const huellaVista = (op, designaciones) => crypto.createHmac('sha256', jwtSecret).update(JSON.stringify({
  operacion: op.id, revision: op.revision, designaciones: designaciones.map(d => [d.id, d.pagador?.version || 0]),
})).digest('hex');
const confirmacionVista = (revision, usuarioId) => crypto.createHmac('sha256', jwtSecret)
  .update(`recibos-institucionales:${revision}:${usuarioId}`).digest('hex');

async function designaciones(db, declaraciones) {
  const resultado = [];
  const grupoActual = new Map();
  for (const d of declaraciones.filter(aplica)) {
    const clave = d.datos?.portal?.grupo?.id || d.id;
    if (!grupoActual.has(clave)) {
      const { id } = await pagadores.expediente(db, d);
      grupoActual.set(clave, { id, pagador: await pagadores.vigente(db, id), periodos: [] });
    }
    grupoActual.get(clave).periodos.push(d.periodo);
  }
  resultado.push(...grupoActual.values());
  return resultado.sort((a, b) => a.id.localeCompare(b.id));
}

function contexto(op, ds, pago, representantes, fecha) {
  if (representantes.some(r => !r.pagador)) falla('Representante/pagador pendiente de designación. Solicite al empleador completar los trámites seleccionados.', 422);
  const identidad = p => [p.documento, p.complemento || '', p.nombre].map(v => v.trim().toUpperCase()).join('|');
  if (new Set(representantes.map(r => identidad(r.pagador))).size !== 1) {
    falla('Los trámites seleccionados tienen distintos representantes/pagadores. Confirme una designación común antes de emitir un recibo consolidado.', 422);
  }
  const periodos = ds.map(d => {
    const af = capturar(d);
    const tasas = new Set((d.datos?.detalles || []).map(linea => Number(linea.porcentajeAporte)));
    if (tasas.size !== 1 || !tasas.has(10)) falla(`El período ${d.periodo} no acredita una tasa única del 10% compatible con la plantilla.`, 422);
    const salario = d.datos?.portal?.formulario?.seccionC?.totalCotizaciones?.totalPlanilla ?? af.salario;
    if ([af.aporte, af.recargos, salario, af.trabajadores, af.diasMora].some(v => v == null)
      || (!af.desgloseMora && !new Prisma.Decimal(af.recargos).isZero())) {
      falla(`Faltan importes o datos verificables para llenar los recibos de ${d.periodo}.`, 422);
    }
    if (new Prisma.Decimal(salario).lte(0) || new Prisma.Decimal(af.aporte).lte(0) || Number(af.trabajadores) <= 0 || Number(af.diasMora) < 0) {
      falla(`Los importes base o cantidad de trabajadores de ${d.periodo} no son válidos para los recibos.`, 422);
    }
    return { ...af, regional: af.regional?.trim(), salario, periodo: d.periodo };
  });
  const [empresa] = ds;
  const total = op.total.toFixed(2);
  const sumar = campo => periodos.reduce((s, p) => s.plus(p[campo] ?? 0), new Prisma.Decimal(0));
  const aporte = sumar('aporte');
  const actualizacion = sumar('actualizacion');
  const intereses = sumar('intereses');
  const multaIntereses = sumar('multaIntereses');
  const multaPlanillas = sumar('multaPlanillas');
  const multaBaja = new Prisma.Decimal(0);
  const multaAfiliacion = new Prisma.Decimal(0);
  const multaNovedades = new Prisma.Decimal(0);
  const multas = multaIntereses.plus(multaPlanillas).plus(multaBaja).plus(multaAfiliacion).plus(multaNovedades);
  const ministerioSalud = new Prisma.Decimal(0);
  const calculado = aporte.plus(actualizacion).plus(intereses).plus(multas).minus(ministerioSalud);
  if (!calculado.eq(total) || !sumar('aporte').plus(sumar('recargos')).eq(total) || !pago?.pagos?.length) {
    falla('Los conceptos de las declaraciones y los comprobantes no concilian con el total de los recibos.', 422);
  }
  const regiones = [...new Set(periodos.map(p => p.regional).filter(Boolean))];
  if (!regiones.length || periodos.some(p => !p.regional)) falla('Falta la administración regional asociada a un período.', 422);
  const lugar = regiones.length === 1 ? regiones[0].replace(/^REGIONAL\s+/i, '') : null;
  if (!lugar) falla('La operación incluye administraciones regionales diferentes. La plantilla requiere un único lugar de emisión.', 422);
  const bancos = [...new Set(pago.pagos.map(p => p.banco).filter(Boolean))].join(', ');
  const comprobantes = [...new Set(pago.pagos.map(p => p.comprobante).filter(Boolean))].join(', ');
  const formaPago = `Depósito bancario · ${bancos || 'Banco habilitado'}${comprobantes ? ` · Comp. ${comprobantes}` : ''}`;
  return {
    fecha: new Intl.DateTimeFormat('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'long' }).format(fecha),
    empresa: empresa.datos.razonSocial, regional: regiones[0], lugar, total,
    periodos: periodos.map(p => p.periodo), trabajadores: periodos.map(p => [p.periodo, p.trabajadores]),
    mora: periodos.map(p => [p.periodo, p.diasMora]), aporte: aporte.toFixed(2), salario: sumar('salario').toFixed(2),
    actualizacion: actualizacion.toFixed(2), intereses: intereses.toFixed(2),
    multaIntereses: multaIntereses.toFixed(2), multaPlanillas: multaPlanillas.toFixed(2),
    multaBaja: multaBaja.toFixed(2), multaAfiliacion: multaAfiliacion.toFixed(2), multaNovedades: multaNovedades.toFixed(2),
    multas: multas.toFixed(2), ministerioSalud: ministerioSalud.toFixed(2),
    formaPago,
    representantes, representante: representantes[0].pagador.nombre,
  };
}

const mes = new Intl.DateTimeFormat('es-BO', { month: 'long', timeZone: 'UTC' });
const mesTexto = p => mes.format(new Date(p + '-01T12:00:00Z')).toUpperCase();
function periodosTexto(periodos) {
  const numero = p => Number(p.slice(0, 4)) * 12 + Number(p.slice(5));
  const grupos = [];
  for (const p of [...new Set(periodos)].sort()) {
    const grupo = grupos.at(-1);
    if (grupo && numero(grupo.at(-1)) + 1 === numero(p)) grupo.push(p);
    else grupos.push([p]);
  }
  return grupos.map(grupo => {
    const a = grupo[0], b = grupo.at(-1);
    if (a === b) return `${mesTexto(a)} DE ${a.slice(0, 4)}`;
    if (a.slice(0, 4) === b.slice(0, 4)) return `${mesTexto(a)} A ${mesTexto(b)} DE ${b.slice(0, 4)}`;
    return `${mesTexto(a)} DE ${a.slice(0, 4)} A ${mesTexto(b)} DE ${b.slice(0, 4)}`;
  }).join(', ').replace(/, ([^,]+)$/, ' Y $1');
}

const RUTA_LOGO = path.join(__dirname, 'plantillas', 'logo-cscra.png');
const RUTA_LOGO_FALLBACK = path.resolve(__dirname, '../../../../frontend/src/assets/icon/logo-cscra.png');
let logoBytesCache = null;
function obtenerLogoBytes() {
  if (logoBytesCache) return logoBytesCache;
  for (const ruta of [RUTA_LOGO, RUTA_LOGO_FALLBACK]) {
    if (fs.existsSync(ruta)) {
      logoBytesCache = fs.readFileSync(ruta);
      return logoBytesCache;
    }
  }
  return null;
}

async function renderizar(tipo, datos, preliminar = false) {
  const oficial = tipo === 'RECIBO_INGRESO_OFICIAL';
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logoBytes = obtenerLogoBytes();
  const logoImg = logoBytes ? await pdf.embedPng(logoBytes) : null;
  const color = rgb(0, 0, 0);
  const borde = rgb(0.55, 0.58, 0.62);
  const fondoSuave = rgb(0.95, 0.96, 0.97);
  const limpiar = valor => String(valor ?? '').normalize('NFC').replace(/[^\x20-\x7e\xa0-\xff’‘“”–—]/g, ' ').trim();

  const formato = v => new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v));
  const monto = (v, ceroComoGuion = true) => {
    if (v === null || v === undefined || v === '') return '-';
    const n = Number(v);
    return ceroComoGuion && Math.abs(n) < 0.005 ? '-' : formato(n);
  };
  const partir = (texto, font, size, maxAncho) => {
    const limpio = limpiar(texto);
    if (!limpio) return [''];
    const lineas = [];
    let renglon = '';
    const ancho = p => font.widthOfTextAtSize(p, size);
    for (const palabra of limpio.split(/\s+/)) {
      if (renglon && ancho(renglon + ' ' + palabra) > maxAncho) { lineas.push(renglon); renglon = ''; }
      if (ancho(palabra) <= maxAncho) { renglon = [renglon, palabra].filter(Boolean).join(' '); continue; }
      for (const letra of palabra) {
        if (ancho(renglon + letra) > maxAncho) { lineas.push(renglon); renglon = ''; }
        renglon += letra;
      }
    }
    if (renglon) lineas.push(renglon);
    return lineas;
  };

  let pagina = pdf.addPage([595.28, 841.89]);
  let y = 790;
  const pintar = (v, x, altura, size = 8.5, font = normal) => pagina.drawText(limpiar(v), { x, y: altura, size, font, color });
  const derecha = (v, xDer, altura, size = 8.5, font = normal) => {
    const t = limpiar(v);
    pintar(t, xDer - font.widthOfTextAtSize(t, size), altura, size, font);
  };
  const centro = (v, altura, size, font = negrita) => pintar(v, (595.28 - font.widthOfTextAtSize(limpiar(v), size)) / 2, altura, size, font);
  const asegurarEspacio = (necesario) => {
    if (y - necesario < 75) {
      pagina = pdf.addPage([595.28, 841.89]);
      y = 790;
      cabecera();
    }
  };
  function cabecera() {
    const inicioY = y;
    centro('CAJA DE SALUD DE CAMINOS Y R.A.', y, 12.5); y -= 17;
    if (!oficial) { centro('CONTROL DE EMPRESAS Y COTIZACIONES', y, 10); y -= 16; }
    centro(tipos[tipo].toUpperCase(), y, 14); y -= 17;
    if (oficial) { centro('(EXPRESADO EN BOLIVIANOS)', y, 8.5); y -= 15; }
    if (preliminar) { centro('BORRADOR · SIN VALIDEZ DOCUMENTAL', y, 9); y -= 15; }
    if (logoImg) {
      const altoEncabezado = Math.max(42, inicioY - y + 6);
      const altoLogo = Math.min(44, altoEncabezado);
      const anchoLogo = (logoImg.width / logoImg.height) * altoLogo;
      const yLogo = y + 6 + (altoEncabezado - altoLogo) / 2;
      pagina.drawImage(logoImg, { x: 46, y: yLogo, width: anchoLogo, height: altoLogo });
    }
    pagina.drawLine({ start: { x: 46, y: y + 4 }, end: { x: 549, y: y + 4 }, thickness: 0.7, color: borde });
    y -= 10;
  }
  function filaCampo(etiqueta, valor, { x = 48, labelW = 135, size = 8.5, fuerte = false } = {}) {
    const fontV = fuerte ? negrita : normal;
    const lineas = partir(valor, fontV, size, 545 - (x + labelW));
    asegurarEspacio(lineas.length * 13 + 4);
    pintar(etiqueta, x, y, size, negrita);
    for (const [idx, l] of lineas.entries()) {
      pintar(l, x + labelW, y - idx * 12, size, fontV);
    }
    y -= Math.max(15, lineas.length * 12 + 4);
  }
  function filaImporte(etiqueta, valPrincipal, { subdetalle = null, x = 64, fuerte = false, sombreado = false } = {}) {
    const size = 8.2;
    const font = fuerte ? negrita : normal;
    const maxTxt = subdetalle !== null ? 320 : 385;
    const lineas = partir(etiqueta, font, size, maxTxt);
    const alto = Math.max(15, lineas.length * 11 + 4);
    asegurarEspacio(alto);
    if (sombreado) {
      pagina.drawRectangle({ x: 46, y: y - alto + 11, width: 503, height: alto, color: fondoSuave, borderColor: borde, borderWidth: 0.5 });
    } else {
      pagina.drawLine({ start: { x: 46, y: y - alto + 11 }, end: { x: 549, y: y - alto + 11 }, thickness: 0.25, color: rgb(0.86, 0.88, 0.9) });
    }
    for (const [idx, l] of lineas.entries()) pintar(l, x, y - idx * 11, size, font);
    if (subdetalle !== null) derecha(subdetalle, 456, y, size, normal);
    if (valPrincipal !== null) derecha(valPrincipal, 544, y, size, font);
    y -= alto;
  }

  cabecera();
  const describir = filas => filas.length === 1 ? String(filas[0][1]) : filas.map(([p, n]) => `${p}: ${n}`).join(' · ');

  if (oficial) {
    asegurarEspacio(36);
    pintar(`${datos.lugar}, ${datos.fecha}`, 48, y, 9, negrita);
    derecha(`Bs. ${formato(datos.total)}`, 544, y, 10, negrita);
    y -= 18;
    filaCampo('Hemos recibido de:', datos.empresa, { labelW: 112, fuerte: true });
    filaCampo('La suma de:', enLetras(datos.total), { labelW: 112 });
    pintar('Por concepto de:', 48, y, 8.5, negrita);
    y -= 14;
    filaImporte(`PAGO DE 10% APORTE MES DE: ${periodosTexto(datos.periodos)}`, formato(datos.aporte), { x: 54, fuerte: true, sombreado: true });
    filaImporte('más: ACTUALIZACION', monto(datos.actualizacion), { x: 64 });
    filaImporte('más: INTERES 1% S/SALDOS', monto(datos.intereses), { x: 64 });
    filaImporte('más: MULTAS', monto(datos.multas), { x: 64 });
    filaImporte('MULTA DEL 10% SOBRE INTERESES', null, { subdetalle: monto(datos.multaIntereses, false), x: 86 });
    filaImporte('MULTA PRESENTACION DE PLANILLA FUERA DE PLAZO', null, { subdetalle: monto(datos.multaPlanillas, false), x: 86 });
    filaImporte('MULTA PRESENTACION DE AVISO DE BAJA FUERA DE PLAZO', null, { subdetalle: monto(datos.multaBaja, false), x: 86 });
    filaImporte('MULTA POR LA AFILIACION FUERA DE PLAZO', null, { subdetalle: monto(datos.multaAfiliacion, false), x: 86 });
    filaImporte('MULTA PRESENTACION AVISO DE NOVEDADES FUERA DE PLAZO', null, { subdetalle: monto(datos.multaNovedades, false), x: 86 });
    filaImporte('menos: MINISTERIO DE SALUD', monto(datos.ministerioSalud), { x: 64 });
    filaImporte('PAGO DE 30% PARA CONVENIO DE PAGOS APORTES DEVENGADOS', '-', { x: 54 });
    filaImporte('CUOTA CONVENIO DE PAGOS POR APORTES DEVENGADOS', '-', { x: 86 });
    filaImporte('PAGO DE 30% PARA CONVENIO DE PAGOS INSPECCION', '-', { x: 54 });
    filaImporte('CUOTA CONVENIO DE PAGOS POR INSPECCION', '-', { x: 86 });
    filaImporte('PAGO DE OTROS INGRESOS', '-', { x: 54 });
    y -= 4;
    filaImporte(`Forma de pago: ${datos.formaPago}`, formato(datos.total), { x: 48 });
    filaImporte('TOTAL Bs.', formato(datos.total), { x: 48, fuerte: true, sombreado: true });
  } else {
    // Bloque 2 columnas fiel a la hoja RECIBO APORTES
    const lineasEmp = partir(datos.empresa, negrita, 8.5, 195);
    const altoCab = Math.max(36, lineasEmp.length * 12 + 12);
    asegurarEspacio(altoCab);
    pagina.drawRectangle({ x: 46, y: y - altoCab + 11, width: 503, height: altoCab, borderColor: borde, borderWidth: 0.6, color: fondoSuave });
    pintar('Cotizante:', 52, y - 2, 8.5, negrita);
    for (const [idx, l] of lineasEmp.entries()) pintar(l, 108, y - 2 - idx * 12, 8.5, negrita);
    pintar('Fecha:', 318, y - 2, 8.5, negrita);
    pintar(datos.fecha, 358, y - 2, 8.5, normal);
    pintar('Administración Regional:', 318, y - 18, 8.5, negrita);
    pintar(datos.regional, 434, y - 18, 8.5, normal);
    y -= altoCab + 6;

    filaCampo('Salario Cotizable:', `Bs. ${formato(datos.salario)}`, { labelW: 150, fuerte: true });
    filaCampo('Aportes:', 'ENFERMEDAD, MATERNIDAD, RIESGO PROFESIONAL', { labelW: 150 });
    filaCampo('Correspondiente al mes de:', periodosTexto(datos.periodos), { labelW: 150 });
    filaCampo('Nº de Trabajadores:', describir(datos.trabajadores), { labelW: 150 });
    filaImporte('Porcentaje aporte: 10%', formato(datos.aporte), { x: 48, fuerte: true, sombreado: true });
    filaCampo('Días de mora:', describir(datos.mora), { labelW: 150 });
    filaImporte('más: ACTUALIZACION', monto(datos.actualizacion), { x: 64 });
    filaImporte('más: INTERES 1% S/SALDOS', monto(datos.intereses), { x: 64 });
    filaImporte('más: MULTAS', monto(datos.multas), { x: 64 });
    filaImporte('MULTA DEL 10% SOBRE INTERESES', null, { subdetalle: monto(datos.multaIntereses, false), x: 86 });
    filaImporte('MULTA PRESENTACION DE PLANILLA FUERA DE PLAZO', null, { subdetalle: monto(datos.multaPlanillas, false), x: 86 });
    filaImporte('MULTA PRESENTACION DE AVISO DE BAJA FUERA DE PLAZO', null, { subdetalle: monto(datos.multaBaja, false), x: 86 });
    filaImporte('MULTA POR LA AFILIACION FUERA DE PLAZO', null, { subdetalle: monto(datos.multaAfiliacion, false), x: 86 });
    filaImporte('MULTA PRESENTACION AVISO DE NOVEDADES FUERA DE PLAZO', null, { subdetalle: monto(datos.multaNovedades, false), x: 86 });
    filaImporte('menos: MINISTERIO DE SALUD', monto(datos.ministerioSalud), { x: 64 });
    filaImporte('TOTAL', `Bs. ${formato(datos.total)}`, { x: 48, fuerte: true, sombreado: true });
    y -= 6;
    filaCampo('Son:', enLetras(datos.total), { labelW: 88, fuerte: true });
    filaCampo('Forma de Pago:', datos.formaPago, { labelW: 88 });
  }

  asegurarEspacio(90);
  y -= 32;
  for (const x of [72, 322]) pagina.drawLine({ start: { x, y }, end: { x: x + 195, y }, thickness: 0.6, color });
  pintar(oficial ? 'RECAUDADOR(A)' : 'Firma Liquidador', 120, y - 14, 8.5, negrita);
  pintar(oficial ? 'SELLO/FIRMA REPRESENTANTE' : 'VoBo Inmediato Superior', 345, y - 14, 8.5, negrita);
  if (oficial) {
    const rep = partir(datos.representante.toUpperCase(), normal, 8, 200);
    for (const [idx, l] of rep.entries()) pintar(l, 326, y - 28 - idx * 11, 8, normal);
  }
  return Buffer.from(await pdf.save());
}

async function emitir(tx, op, decision, datos, origen = 'OPERACION_PAGO') {
  for (const [tipo, titulo] of Object.entries(tipos)) {
    await registro.emitir({ origen, referencia: op.id, empresaId: op.empresaId,
      gestion: Number(datos.periodos[0].slice(0, 4)), tipo, titulo, nombre: tipo.toLowerCase() + '.pdf',
      revision: decision.id, fecha: decision.fecha, usuarioId: decision.usuarioId,
      renderizar: () => renderizar(tipo, datos),
    }, tx);
  }
}

module.exports = { tipos, aplica, contexto, designaciones, huellaVista, confirmacionVista, renderizar, emitir, periodosTexto };
