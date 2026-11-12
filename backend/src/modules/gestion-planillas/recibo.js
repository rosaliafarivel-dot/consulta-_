const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

// Plantilla sustituible. Recibe exclusivamente el snapshot de la aprobación.
async function generarRecibo(d, decision, recibo) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(recibo.numero);
  pdf.setCreationDate(new Date(recibo.fecha));
  pdf.setModificationDate(new Date(recibo.fecha));
  const fuente = await pdf.embedFont(StandardFonts.Helvetica);
  let pagina = pdf.addPage([595, 842]);
  let y = 790;
  const linea = (texto, tamano = 11) => {
    // Helvetica estándar: no se incluyen glifos arbitrarios o instrucciones PDF.
    const limpio = String(texto).replace(/[^\x20-\x7e\xa0-\xff]/g, '-');
    const palabras = limpio.split(/\s+/);
    let fila = '';
    for (const palabra of palabras) {
      if (fuente.widthOfTextAtSize(`${fila} ${palabra}`, tamano) > 490 && fila) { escribir(fila); fila = ''; }
      fila += `${fila ? ' ' : ''}${palabra}`;
    }
    escribir(fila);
    function escribir(t) {
      if (y < 60) { pagina = pdf.addPage([595, 842]); y = 790; }
      pagina.drawText(t, { x: 50, y, size: tamano, font: fuente, color: rgb(0.12, 0.2, 0.25) }); y -= tamano + 9;
    }
  };
  const bs = valor => `Bs ${String(valor).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
  linea('CAJA DE SALUD DE CAMINOS', 18);
  linea('INTEGRA - Gestión de Planillas', 13);
  y -= 12;
  linea('CONSTANCIA INTERNA PROVISIONAL', 13);
  linea('NO SUSTITUYE COMPROBANTE BANCARIO DE PAGO', 10);
  y -= 16;
  for (const [nombre, valor] of Object.entries({
    'Número': recibo.numero, 'COT-01': d.codigo, 'Empresa': d.datos.razonSocial,
    'Código patronal': d.datos.codigoPatronal || 'No registrado', 'Periodo': d.periodo,
    'Aprobación (Bolivia)': new Date(decision.fecha).toLocaleString('es-BO', { timeZone: 'America/La_Paz' }),
    'Emisión (Bolivia)': new Date(recibo.fecha).toLocaleString('es-BO', { timeZone: 'America/La_Paz' }),
    'Funcionario': decision.funcionario, 'Aporte': bs(d.datos.aporte),
    'Complementarios': bs(d.datos.complementarios), 'Recargos / actualización': bs(d.datos.recargos),
    'Total aprobado': bs(recibo.total.toString()), 'Estado': 'APROBADO',
  })) linea(`${nombre}: ${valor}`);
  y -= 16;
  linea('Verificación documental institucional. No constituye confirmación directa del banco.', 10);
  linea('Plantilla pendiente de sustitución por el formato institucional autorizado.', 10);
  return Buffer.from(await pdf.save());
}
module.exports = { generarRecibo };
