const crypto = require('crypto');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { Prisma } = require('.prisma/integra-app-client');
const env = require('../../config/env');
const { falla, validarPagoTotal } = require('./reglas');
const trazabilidad = require('../trazabilidad-documental/documentos.service');

const ordenar = v => Array.isArray(v) ? v.map(ordenar) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenar(v[k])])) : v;
const firma = datos => crypto.createHmac('sha256', process.env.RECIBO_SELLADO_CLAVE || env.jwtSecret)
  .update('INTEGRA:RECIBO:v1\n' + JSON.stringify(ordenar(datos))).digest('hex');
const texto = v => String(v ?? '').replace(/[^\x20-\x7e\xa0-\xff]/g, ' ').trim();

async function documento(datos, sello, complementaria = false) {
  if (datos.af06 && !complementaria) return require('./af06').documento(datos, sello);
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page, y;
  const nuevaPagina = () => { page = pdf.addPage([595.28, 841.89]); y = 785; };
  nuevaPagina();
  const escribir = (valor, size = 11, fuerte = false) => {
    const f = fuerte ? bold : font;
    const palabras = texto(valor).split(/\s+/); let linea = '';
    const pintar = () => { if (y < 65) nuevaPagina(); page.drawText(linea, { x: 48, y, font: f, size, color: rgb(0, 0, 0) }); y -= size + 7; };
    for (let palabra of palabras) {
      // Divide también códigos o nombres sin espacios para evitar recortes.
      while (f.widthOfTextAtSize(palabra, size) > 495) {
        if (linea) { pintar(); linea = ''; }
        let n = palabra.length; while (f.widthOfTextAtSize(palabra.slice(0, n), size) > 495) n--;
        linea = palabra.slice(0, n); pintar(); linea = ''; palabra = palabra.slice(n);
      }
      if (linea && f.widthOfTextAtSize(linea + ' ' + palabra, size) > 495) { pintar(); linea = ''; }
      linea += (linea ? ' ' : '') + palabra;
    }
    if (linea) pintar();
  };
  escribir('CSCyRA | INTEGRA', 20, true);
  escribir(complementaria ? 'BOLETA COMPLEMENTARIA' : 'RECIBO DE APORTES', 17, true);
  escribir(complementaria ? datos.numeroComplementaria : datos.numero, 12, true); y -= 14;
  escribir(`Emisión: ${new Intl.DateTimeFormat('es-BO', { timeZone: 'America/La_Paz', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(datos.fecha))} (Bolivia)`);
  escribir(`Empresa: ${datos.razonSocial}`);
  escribir(`NIT: ${datos.nit || 'No registrado'} | Patronal: ${datos.patronal || 'No registrado'}`);
  if (datos.periodos) {
    escribir('Períodos cancelados', 12, true);
    for (const p of datos.periodos) {
      const mes = new Intl.DateTimeFormat('es-BO', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${p.periodo}-01T12:00:00Z`));
      escribir(`${mes} | ${p.codigo || 'COT-01 no disponible'} | Bs ${p.importe}`);
    }
  } else escribir(`Trámite: ${datos.codigo || datos.declaracionId} | Período: ${datos.periodo}`);
  y -= 14;
  escribir(`Total liquidado: Bs ${datos.totalDeclarado}`, 12, true);
  escribir(`Pago acreditado: Bs ${datos.pagado}`, 12, true);
  escribir(`Saldo pendiente: Bs ${datos.saldo}`, 12, true); y -= 14;
  for (const pago of datos.pago.pagos || [datos.pago]) {
    escribir(`Banco: ${pago.banco} | Comprobante: ${pago.comprobante} | Fecha de depósito: ${pago.fechaPago}`);
    escribir(`Pago: Bs ${pago.monto}${pago.fechaPresencial ? ' | Presentación presencial: ' + pago.fechaPresencial : ''}`);
  }
  escribir(`Verificado por: ${datos.funcionario}`);
  escribir(`Decisión: ${datos.decisionId}`); y -= 14;
  escribir(complementaria
    ? 'Importe a completar según esta liquidación. Esta boleta no acredita el pago del saldo. Preséntela con el comprobante complementario en ventanilla.'
    : datos.saldo === '0.00' ? 'Pago total registrado para esta liquidación.' : 'Pago con saldo pendiente. La boleta complementaria indica el importe por completar.');
  y -= 14; escribir('Sello digital de integridad del sistema (HMAC-SHA256)', 10, true);
  escribir(sello.slice(0, 32), 10); escribir(sello.slice(32), 10);
  escribir('Documento generado desde una decisión y un comprobante verificados en INTEGRA. El sello identifica el registro del sistema; no es una firma certificada de una entidad externa.', 9);
  for (const [i, p] of pdf.getPages().entries()) p.drawText(`${i + 1} / ${pdf.getPageCount()}  -  ${datos.numero}`, { x: 48, y: 30, size: 9, font });
  return Buffer.from(await pdf.save());
}

async function emitir(tx, d, decision, funcionario) {
  const pagado = new Prisma.Decimal(validarPagoTotal(d.pagoVerificado.monto, d.total));
  const saldo = new Prisma.Decimal(d.total).minus(pagado);
  const numero = `REC-${decision.id.toUpperCase()}`;
  const numeroComplementaria = saldo.gt(0) ? `COMP-${decision.id.toUpperCase()}` : null;
  const datos = { version: 2, trazabilidad: true, af06: require('./af06-datos').capturar(d), numero, numeroComplementaria, fecha: decision.fecha.toISOString(),
    decisionId: decision.id, declaracionId: d.id, planillaId: d.planillaId ?? null, codigo: d.codigo, empresaId: d.empresaId,
    razonSocial: d.datos.razonSocial, nit: d.datos.nit || null, patronal: d.datos.codigoPatronal || null,
    periodo: d.periodo, totalDeclarado: new Prisma.Decimal(d.total).toFixed(2), pagado: pagado.toFixed(2), saldo: saldo.toFixed(2),
    pago: d.pagoVerificado, funcionario };
  const sello = firma(datos);
  const pdf = await emitirPdf(tx, datos, sello, decision);
  const complemento = numeroComplementaria ? await emitirPdf(tx, datos, sello, decision, true) : null;
  return tx.reciboGestion.create({ data: { decisionId: decision.id, numero, fecha: decision.fecha, total: pagado,
    datos, sello, numeroComplementaria, contenido: pdf.contenido,
    complementaria: complemento?.contenido ?? null } });
}
async function emitirOperacion(tx, op, ds, decision, funcionario, pago, representantes) {
  const total = op.total.toFixed(2);
  const montos = new Map(op.periodos.map(p => [p.declaracionId, p.importe]));
  const sumaPeriodos = ds.reduce((s, d) => s.plus(montos.get(d.id)), new Prisma.Decimal(0));
  const sumaPagos = pago.pagos.reduce((s, p) => s.plus(p.monto), new Prisma.Decimal(0));
  if (!sumaPeriodos.eq(total) || !sumaPagos.eq(total)) falla('El recibo requiere una conciliación exacta.', 422);
  const { capturar, consolidar } = require('./af06-datos');
  const periodos = ds.map(d => ({ declaracionId: d.id, codigo: d.codigo, periodo: d.periodo,
    importe: montos.get(d.id).toFixed(2), af06: capturar(d) }));
  const [primera] = ds;
  const numero = `REC-${decision.id.toUpperCase()}`;
  const datos = { version: 3, trazabilidad: true, numero, numeroComplementaria: null, fecha: decision.fecha.toISOString(), decisionId: decision.id,
    operacionId: op.id, declaracionId: primera.id, codigo: primera.codigo, periodo: primera.periodo, empresaId: op.empresaId,
    razonSocial: primera.datos.razonSocial, nit: primera.datos.nit || null, patronal: primera.datos.codigoPatronal || null,
    periodos, af06: consolidar(periodos), totalDeclarado: total, pagado: total, saldo: '0.00', pago, funcionario,
    ...(representantes && { representantes: JSON.parse(JSON.stringify(representantes)) }) };
  const sello = firma(datos);
  const pdf = await emitirPdf(tx, datos, sello, decision);
  return tx.reciboGestion.create({ data: { operacionId: op.id, decisionId: decision.id, numero, fecha: decision.fecha,
    total: op.total, datos, sello, contenido: pdf.contenido } });
}

function vinculacion(datos) {
  return {
    origen: datos.operacionId ? 'OPERACION_PAGO' : datos.planillaId ? 'PLANILLA_SALARIOS' : 'GESTION_PLANILLAS',
    referencia: String(datos.operacionId || datos.planillaId || datos.declaracionId),
  };
}

function emitirPdf(tx, datos, sello, decision, complementaria = false) {
  const tipo = complementaria ? 'BOLETA_COMPLEMENTARIA' : 'RECIBO_COTIZACIONES';
  const numero = complementaria ? datos.numeroComplementaria : datos.numero;
  return trazabilidad.emitir({
    ...vinculacion(datos), empresaId: datos.empresaId,
    periodo: datos.operacionId ? undefined : datos.periodo, gestion: Number(datos.periodo.slice(0, 4)),
    tipo, titulo: complementaria ? 'Boleta complementaria' : 'Recibo oficial de cotizaciones',
    nombre: numero + '.pdf', revision: decision.id, fecha: decision.fecha, usuarioId: decision.usuarioId,
    renderizar: () => documento(datos, sello, complementaria),
  }, tx);
}

async function archivoRecibo(recibo, complementaria) {
  const contenido = complementaria ? recibo.complementaria : recibo.contenido;
  if (!contenido) falla('Documento no disponible para este trámite.', 404);
  const numero = complementaria ? recibo.numeroComplementaria : recibo.numero;
  if (!recibo.datos.trazabilidad) return { contenido, numero };
  const documento = await require('../../config/prisma-client').documentoEmitido.findFirst({
    where: {
      expediente: vinculacion(recibo.datos),
      tipo: complementaria ? 'BOLETA_COMPLEMENTARIA' : 'RECIBO_COTIZACIONES',
      sha256: trazabilidad.sha256(contenido),
    },
  });
  if (!documento) falla('El archivo no figura en el registro documental.', 409);
  return { documento, contenido: documento.contenido, numero };
}

function enviarRecibo(res, recibo) {
  if (recibo.documento) return trazabilidad.enviar(res, recibo.documento);
  require('../trazabilidad-documental/control-emision').autorizarPdf(res, 'HISTORICO');
  res.set('X-Documento-Historico', '1');
  res.set('Content-Disposition', `inline; filename="${recibo.numero}.pdf"`);
  res.type('application/pdf').send(recibo.contenido);
}
function verificarSello(recibo) {
  if (!recibo?.datos || !/^[a-f0-9]{64}$/.test(recibo.sello || '') || !crypto.timingSafeEqual(Buffer.from(firma(recibo.datos), 'hex'), Buffer.from(recibo.sello, 'hex'))) {
    falla('No se pudo verificar la integridad del documento. Consulte al administrador.', 409);
  }
}
async function documentoPropio(codigo, empresaId, complementaria = false) {
  const recibo = await require('../../config/prisma-client').reciboGestion.findFirst({ where: {
    OR: [{ decision: { declaracion: { codigo, empresaId } } }, { operacion: { empresaId, decisiones: { some: { declaracion: { codigo, empresaId } } } } }],
  } });
  if (!recibo) falla('Documento no disponible para su empresa.', 404);
  verificarSello(recibo);
  return archivoRecibo(recibo, complementaria);
}
module.exports = { emitir, emitirOperacion, documento, verificarSello, documentoPropio, archivoRecibo, enviarRecibo, firmarDatos: firma };
