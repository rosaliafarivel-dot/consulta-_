const { PDFDocument, PDFArray, decodePDFRawStream } = require('pdf-lib');
const { documento } = require('./recibos');

describe('Impresión del recibo y la boleta complementaria', () => {
  test.each([false, true])('fondo blanco y texto negro (complementaria: %s)', async complementaria => {
    const datos = {
      numero: 'REC-QA-001', numeroComplementaria: 'COMP-QA-001', fecha: '2026-11-16T12:00:00Z',
      razonSocial: 'EMPRESA DE PRUEBA', nit: 'QA', patronal: 'QA-001', codigo: 'NTC-QA-001',
      declaracionId: 'QA-001', periodo: '2026-10', totalDeclarado: '330.00', pagado: '300.00', saldo: '30.00',
      pago: { banco: 'BANCO QA', comprobante: 'QA-001', fechaPago: '2026-11-16' },
      funcionario: 'REVISOR QA', decisionId: 'DECISION-QA-001'
    };
    const contenido = await documento(datos, 'a'.repeat(64), complementaria);
    const pdf = await PDFDocument.load(contenido);
    expect(pdf.getPageCount()).toBeGreaterThan(0);
    let colores = 0;
    for (const pagina of pdf.getPages()) {
      const contenidoPagina = pagina.node.Contents();
      const referencias = contenidoPagina instanceof PDFArray ? contenidoPagina.asArray() : [contenidoPagina];
      const operadores = referencias.map(ref => Buffer.from(decodePDFRawStream(pdf.context.lookup(ref)).decode()).toString('latin1')).join('\n');
      for (const color of operadores.matchAll(/([\d.]+) ([\d.]+) ([\d.]+) rg/g)) {
        colores++;
        expect(color.slice(1).map(Number)).toEqual([0, 0, 0]);
      }
      // Estos comprobantes no necesitan bloques de fondo: conservan el papel blanco.
      expect(operadores).not.toMatch(/\n(?:f|f\*|B|B\*)\s*(?:\n|$)/);
    }
    expect(colores).toBeGreaterThan(0);
  });
});
