const { PDFDocument, decodePDFRawStream } = require('pdf-lib');
const { identificarPdf } = require('./documentos-pdf');
const leerQr = require('jsqr');

test('el pie documental se agrega fuera de las transformaciones de la plantilla', async () => {
  const original = await PDFDocument.create();
  original.addPage([595, 842]).drawText('Contenido institucional');
  original.addPage([842, 595]).drawText('Anexo horizontal');
  const identidad = {
    uuid: 'c5ba481d-6a46-4cd0-bc58-e90a94de991c',
    url: 'https://portal.example.org/verificar/documento/c5ba481d-6a46-4cd0-bc58-e90a94de991c',
    codigo: 'DOC-2026-QA',
    expediente: 'EXP-2026-QA',
    version: 1,
    fecha: new Date('2026-12-03T12:00:00Z'),
  };
  const emitido = await PDFDocument.load(await identificarPdf(await original.save(), identidad));
  expect(emitido.getPageCount()).toBe(2);
  for (const pagina of emitido.getPages()) {
    const contenidos = pagina.node.Contents();
    const ultimo = emitido.context.lookup(contenidos.get(contenidos.size() - 1));
    const comandos = Buffer.from(decodePDFRawStream(ultimo).decode()).toString();
    expect(comandos).toContain(Buffer.from('UUID ' + identidad.uuid).toString('hex').toUpperCase());
    expect(comandos).toContain('1 0 0 1 20 73 Tm');
    expect(comandos).toContain('1 0 0 1 20 22 Tm');
    const lado = 300;
    const pixeles = new Uint8ClampedArray(lado * lado * 4).fill(255);
    const bordeIzquierdo = pagina.getWidth() - 100;
    for (const bloque of comandos.split('Q\n')) {
      if (!bloque.includes('0 0 0 rg')) continue;
      const traslacion = /1 0 0 1 ([\d.]+) ([\d.]+) cm/.exec(bloque);
      const rectangulo = /0 0 m\n0 ([\d.]+) l\n([\d.]+) [\d.]+ l/.exec(bloque);
      if (!traslacion || !rectangulo) continue;
      const izquierda = (Number(traslacion[1]) - bordeIzquierdo) * 3;
      const superior = (100 - Number(traslacion[2]) - Number(rectangulo[1])) * 3;
      const derecha = izquierda + Number(rectangulo[2]) * 3;
      const inferior = superior + Number(rectangulo[1]) * 3;
      for (let fila = Math.max(0, Math.ceil(superior - 0.5)); fila < Math.min(lado, inferior - 0.5); fila++) {
        for (let columna = Math.max(0, Math.ceil(izquierda - 0.5)); columna < Math.min(lado, derecha - 0.5); columna++) {
          const indice = (fila * lado + columna) * 4;
          pixeles[indice] = 0;
          pixeles[indice + 1] = 0;
          pixeles[indice + 2] = 0;
        }
      }
    }
    expect(leerQr(pixeles, lado, lado)?.data).toBe(identidad.url);
  }
});
