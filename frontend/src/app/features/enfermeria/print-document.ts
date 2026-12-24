export function imprimirDocumento(titulo: string, cuerpo: string, orientacion: 'portrait' | 'landscape' | 'a3-landscape', estilos = ''): boolean {
  const ventana = window.open('', '_blank', 'width=1100,height=800');
  if (!ventana) {
    window.alert('El navegador bloqueó la hoja de impresión. Permite las ventanas emergentes para INTEGRA e inténtalo otra vez.');
    return false;
  }
  ventana.document.open();
  const pagina = orientacion === 'a3-landscape' ? 'A3 landscape' : `A4 ${orientacion}`;
  ventana.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titulo}</title><style>
    @page{size:${pagina};margin:12mm}*{box-sizing:border-box}body{margin:0;color:#171717;background:#fff;font-family:Arial,Helvetica,sans-serif;font-size:11px}.document{width:100%;margin:0 auto}.document-head{position:relative;display:grid;grid-template-columns:1fr 2fr 1fr;align-items:center;min-height:54px;margin-bottom:16px;text-align:center}.institution{justify-self:start;font-size:10px;font-weight:700;line-height:1.3}.document-head h1{margin:0;font-size:19px}.brand{justify-self:end;font-size:11px;font-weight:700;color:#333}.meta{display:flex;align-items:baseline;gap:6px;min-height:26px;border-bottom:1px dotted #777}.meta-right{margin-left:auto}.grid{width:100%;border-collapse:collapse;table-layout:fixed}.grid th,.grid td{border:1px solid #555;padding:5px 6px;text-align:center;vertical-align:middle}.grid th{font-size:9px;font-weight:700}.grid td{height:25px;font-size:10px}.grid .left{text-align:left}.grid tfoot td{font-weight:700}.signatures{display:grid;grid-template-columns:1fr 1fr;gap:32px 72px;margin:42px 16px 0;text-align:center}.signature{min-height:55px;border-bottom:1px dotted #444}.signature-label{padding-top:5px;font-size:9px;line-height:1.4}.totals{display:flex;justify-content:flex-end;gap:20px;margin:12px 0;font-size:11px}.report-grid th,.report-grid td{padding:5px;font-size:9px}.report-grid th:last-child,.report-grid td:last-child{text-align:left}.footer-note{margin-top:8px;font-size:9px;color:#444}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  ${estilos}</style></head><body>${cuerpo}</body></html>`);
  ventana.document.close();
  ventana.focus();
  setTimeout(() => ventana.print(), 300);
  return true;
}

export function escaparImpresion(valor: unknown): string {
  return String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] || c);
}
