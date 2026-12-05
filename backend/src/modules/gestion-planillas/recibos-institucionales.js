const crypto = require('node:crypto');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { Prisma } = require('@prisma/client');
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
    return { ...af, regional: af.regional?.trim(), salario, periodo: d.periodo };
  });
  const [empresa] = ds;
  const total = op.total.toFixed(2);
  const sumar = campo => periodos.reduce((s, p) => s.plus(p[campo] ?? 0), new Prisma.Decimal(0));
  if (!sumar('aporte').plus(sumar('recargos')).eq(total) || !pago?.pagos?.length) {
    falla('Los conceptos de las declaraciones y los comprobantes no concilian con el total de los recibos.', 422);
  }
  const regiones = [...new Set(periodos.map(p => p.regional).filter(Boolean))];
  if (!regiones.length || periodos.some(p => !p.regional)) falla('Falta la administración regional asociada a un período.', 422);
  const lugar = regiones.length === 1 ? regiones[0].replace(/^REGIONAL\s+/i, '') : null;
  if (!lugar) falla('La operación incluye administraciones regionales diferentes. La plantilla requiere un único lugar de emisión.', 422);
  return {
    fecha: new Intl.DateTimeFormat('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'long' }).format(fecha),
    empresa: empresa.datos.razonSocial, regional: regiones[0], lugar, total,
    periodos: periodos.map(p => p.periodo), trabajadores: periodos.map(p => [p.periodo, p.trabajadores]),
    mora: periodos.map(p => [p.periodo, p.diasMora]), aporte: sumar('aporte').toFixed(2), salario: sumar('salario').toFixed(2),
    actualizacion: sumar('actualizacion').toFixed(2), intereses: sumar('intereses').toFixed(2),
    multaIntereses: sumar('multaIntereses').toFixed(2), multaPlanillas: sumar('multaPlanillas').toFixed(2),
    multas: sumar('multaIntereses').plus(sumar('multaPlanillas')).toFixed(2),
    formaPago: 'Depósito bancario · ' + [...new Set(pago.pagos.map(p => p.banco).filter(Boolean))].join(', '),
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

async function renderizar(tipo, datos, preliminar = false) {
  const oficial = tipo === 'RECIBO_INGRESO_OFICIAL';
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const color = rgb(0, 0, 0);
  const limpiar = valor => String(valor ?? '').normalize('NFC').replace(/[^\x20-\x7e\xa0-\xff’‘“”–—]/g, ' ').trim();
  let pagina = pdf.addPage([595.28, 841.89]), y = 787;
  const pintar = (v, x, altura, size, font = normal) => pagina.drawText(limpiar(v), { x, y: altura, size, font, color });
  const centro = (v, altura, size, font = negrita) => pintar(v, (595.28 - font.widthOfTextAtSize(limpiar(v), size)) / 2, altura, size, font);
  function cabecera() {
    centro('CAJA DE SALUD DE CAMINOS Y R.A.', y, 13); y -= 22;
    if (!oficial) { centro('CONTROL DE EMPRESAS Y COTIZACIONES', y, 11); y -= 20; }
    centro(tipos[tipo].toUpperCase(), y, 15); y -= 21;
    if (oficial) { centro('(EXPRESADO EN BOLIVIANOS)', y, 9); y -= 20; }
    if (preliminar) { centro('BORRADOR · SIN VALIDEZ DOCUMENTAL', y, 10); y -= 17; }
    y -= 10;
  }
  function linea(etiqueta, valor = '', { x = 48, derecha = false, fuerte = false } = {}) {
    const font = fuerte ? negrita : normal;
    const size = 9;
    const espacio = derecha ? 395 - x : 500 - (x - 48);
    const texto = limpiar(etiqueta + (derecha ? '' : valor ? ' ' + valor : ''));
    const lineas = [];
    let renglon = '';
    const ancho = p => font.widthOfTextAtSize(p, size);
    for (const palabra of texto.split(/\s+/)) {
      if (renglon && ancho(renglon + ' ' + palabra) > espacio) {
        lineas.push(renglon);
        renglon = '';
      }
      if (ancho(palabra) <= espacio) {
        renglon = [renglon, palabra].filter(Boolean).join(' ');
        continue;
      }
      for (const letra of palabra) {
        if (ancho(renglon + letra) > espacio) {
          lineas.push(renglon);
          renglon = '';
        }
        renglon += letra;
      }
    }
    lineas.push(renglon);
    for (const [indice, contenido] of lineas.entries()) {
      if (y < 170) { pagina = pdf.addPage([595.28, 841.89]); y = 787; cabecera(); }
      pintar(contenido, x, y, size, font);
      if (derecha && indice === 0) pintar(valor, 542 - font.widthOfTextAtSize(limpiar(valor), size), y, size, font);
      y -= 16;
    }
  }
  const formato = v => new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v));
  const importe = (etiqueta, valor, fuerte = false) => linea(etiqueta, valor == null ? '-' : formato(valor), { x: 83, derecha: true, fuerte });
  cabecera();
  if (oficial) {
    linea(`${datos.lugar}, ${datos.fecha}`, 'Bs. ' + formato(datos.total), { derecha: true, fuerte: true });
    linea('Hemos recibido de:', datos.empresa);
    linea('La suma de:', enLetras(datos.total));
    linea('Por concepto de:');
    linea('PAGO DE 10% APORTE MES DE:', periodosTexto(datos.periodos), { x: 83 });
  } else {
    linea('Fecha:', datos.fecha);
    linea('Cotizante:', datos.empresa);
    linea('Administración Regional:', datos.regional);
    linea('Salario Cotizable:', 'Bs. ' + formato(datos.salario));
    linea('Aportes:', 'ENFERMEDAD, MATERNIDAD, RIESGO PROFESIONAL');
    linea('Correspondiente al mes de:', periodosTexto(datos.periodos));
    const describir = filas => filas.length === 1 ? String(filas[0][1]) : filas.map(([p, n]) => `${p}: ${n}`).join(' · ');
    linea('Nº de Trabajadores:', describir(datos.trabajadores));
    importe('Porcentaje aporte: 10%', datos.aporte);
    linea('Días de mora:', describir(datos.mora));
  }
  if (oficial) importe('APORTES', datos.aporte);
  importe('más: ACTUALIZACIÓN', datos.actualizacion);
  importe('más: INTERÉS 1% S/SALDOS', datos.intereses);
  importe('más: MULTAS', datos.multas);
  importe('   MULTA DEL 10% SOBRE INTERESES', datos.multaIntereses);
  importe('   MULTA PRESENTACIÓN DE PLANILLA FUERA DE PLAZO', datos.multaPlanillas);
  importe('   MULTA PRESENTACIÓN DE AVISO DE BAJA FUERA DE PLAZO', null);
  importe('   MULTA POR LA AFILIACIÓN FUERA DE PLAZO', null);
  importe('   MULTA PRESENTACIÓN AVISO DE NOVEDADES FUERA DE PLAZO', null);
  importe('menos: MINISTERIO DE SALUD', null);
  if (oficial) {
    for (const concepto of ['PAGO DE 30% PARA CONVENIO DE PAGOS APORTES DEVENGADOS',
      'CUOTA CONVENIO DE PAGOS POR APORTES DEVENGADOS', 'PAGO DE 30% PARA CONVENIO DE PAGOS INSPECCIÓN',
      'CUOTA CONVENIO DE PAGOS POR INSPECCIÓN', 'PAGO DE OTROS INGRESOS']) importe(concepto, null);
    linea('Forma de pago:', datos.formaPago);
  }
  importe('TOTAL Bs.', datos.total, true);
  if (!oficial) {
    linea('Son:', enLetras(datos.total));
    linea('Forma de Pago:', datos.formaPago);
  }
  if (y < 220) { pagina = pdf.addPage([595.28, 841.89]); y = 787; cabecera(); }
  y -= 36;
  for (const x of [78, 320]) pagina.drawLine({ start: { x, y }, end: { x: x + 190, y }, thickness: 0.5, color });
  pintar(oficial ? 'RECAUDADOR(A)' : 'Firma Liquidador', 116, y - 17, 9, negrita);
  pintar(oficial ? 'SELLO/FIRMA REPRESENTANTE' : 'VoBo Inmediato Superior', 330, y - 17, 9, negrita);
  if (oficial) { y -= 35; linea('', datos.representante.toUpperCase(), { x: 321 }); }
  return Buffer.from(await pdf.save());
}

async function emitir(tx, op, decision, datos) {
  for (const [tipo, titulo] of Object.entries(tipos)) {
    await registro.emitir({ origen: 'OPERACION_PAGO', referencia: op.id, empresaId: op.empresaId,
      gestion: Number(datos.periodos[0].slice(0, 4)), tipo, titulo, nombre: tipo.toLowerCase() + '.pdf',
      revision: decision.id, fecha: decision.fecha, usuarioId: decision.usuarioId,
      renderizar: () => renderizar(tipo, datos),
    }, tx);
  }
}

module.exports = { tipos, aplica, contexto, designaciones, huellaVista, confirmacionVista, renderizar, emitir, periodosTexto };
