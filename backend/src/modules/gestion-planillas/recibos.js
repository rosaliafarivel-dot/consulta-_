const crypto = require('crypto');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { Prisma } = require('@prisma/client');
const env = require('../../config/env');
const { falla } = require('./reglas');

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
  escribir(`Trámite: ${datos.codigo || datos.declaracionId} | Período: ${datos.periodo}`); y -= 14;
  escribir(`Total liquidado: Bs ${datos.totalDeclarado}`, 12, true);
  escribir(`Pago acreditado: Bs ${datos.pagado}`, 12, true);
  escribir(`Saldo pendiente: Bs ${datos.saldo}`, 12, true); y -= 14;
  escribir(`Banco: ${datos.pago.banco}`);
  escribir(`Comprobante: ${datos.pago.comprobante} | Fecha de depósito: ${datos.pago.fechaPago}`);
  if (datos.pago.fechaPresencial) escribir(`Fecha de presentación presencial: ${datos.pago.fechaPresencial}`);
  escribir(`Verificado por: ${datos.funcionario}`);
  escribir(`Decisión: ${datos.decisionId}`); y -= 14;
  escribir(complementaria
    ? 'Importe a completar según esta liquidación. Esta boleta no acredita el pago del saldo. Preséntela con el comprobante complementario en ventanilla.'
    : datos.saldo === '0.00' ? 'Pago total registrado para esta liquidación.' : 'Pago parcial recibido. Se emite boleta complementaria; el saldo continúa pendiente en la matriz.');
  y -= 14; escribir('Sello digital de integridad del sistema (HMAC-SHA256)', 10, true);
  escribir(sello.slice(0, 32), 10); escribir(sello.slice(32), 10);
  escribir('Documento generado desde una decisión y un comprobante verificados en INTEGRA. El sello identifica el registro del sistema; no es una firma certificada de una entidad externa.', 9);
  for (const [i, p] of pdf.getPages().entries()) p.drawText(`${i + 1} / ${pdf.getPageCount()}  -  ${datos.numero}`, { x: 48, y: 30, size: 9, font });
  return Buffer.from(await pdf.save());
}

async function emitir(tx, d, decision, funcionario) {
  const pagado = new Prisma.Decimal(d.pagoVerificado.monto);
  const saldo = new Prisma.Decimal(d.total).minus(pagado);
  if (pagado.lte(0) || saldo.lt(0)) falla('El pago debe ser positivo y no superar el total liquidado.', 422);
  const numero = `REC-${decision.id.toUpperCase()}`;
  const numeroComplementaria = saldo.gt(0) ? `COMP-${decision.id.toUpperCase()}` : null;
  const datos = { version: 2, af06: require('./af06-datos').capturar(d), numero, numeroComplementaria, fecha: decision.fecha.toISOString(),
    decisionId: decision.id, declaracionId: d.id, codigo: d.codigo, empresaId: d.empresaId,
    razonSocial: d.datos.razonSocial, nit: d.datos.nit || null, patronal: d.datos.codigoPatronal || null,
    periodo: d.periodo, totalDeclarado: new Prisma.Decimal(d.total).toFixed(2), pagado: pagado.toFixed(2), saldo: saldo.toFixed(2),
    pago: d.pagoVerificado, funcionario };
  const sello = firma(datos);
  return tx.reciboGestion.create({ data: { decisionId: decision.id, numero, fecha: decision.fecha, total: pagado,
    datos, sello, numeroComplementaria, contenido: await documento(datos, sello),
    complementaria: numeroComplementaria ? await documento(datos, sello, true) : null } });
}
function verificarSello(recibo) {
  if (!recibo?.datos || !/^[a-f0-9]{64}$/.test(recibo.sello || '') || !crypto.timingSafeEqual(Buffer.from(firma(recibo.datos), 'hex'), Buffer.from(recibo.sello, 'hex'))) {
    falla('No se pudo verificar la integridad del documento. Consulte al administrador.', 409);
  }
}
async function documentoPropio(codigo, empresaId, complementaria = false) {
  const recibo = await require('../../config/prisma-client').reciboGestion.findFirst({ where: { decision: { declaracion: { codigo, empresaId } } } });
  if (!recibo) falla('Documento no disponible para su empresa.', 404);
  verificarSello(recibo);
  const contenido = complementaria ? recibo.complementaria : recibo.contenido;
  if (!contenido) falla('Documento no disponible para este trámite.', 404);
  return { contenido, numero: complementaria ? recibo.numeroComplementaria : recibo.numero };
}
module.exports = { emitir, documento, verificarSello, documentoPropio };
