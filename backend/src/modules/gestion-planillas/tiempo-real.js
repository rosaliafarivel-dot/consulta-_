const prisma = require('../../config/prisma-client');

// Revisión confirmada en PostgreSQL: funciona con varias instancias y tras reinicios.
async function revision(empresaId) {
  const r = await prisma.sincronizacionPortal.aggregate({ where: empresaId ? { empresaId } : {}, _sum: { version: true }, _count: true });
  return `${r._count}:${r._sum.version || 0}`;
}
async function emitir(req, res, autorizar) {
  const empresaId = await autorizar();
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' });
  res.flushHeaders();
  let terminado = false, anterior = '', ciclos = 0, temporizador;
  const cerrar = () => { terminado = true; clearTimeout(temporizador); };
  res.on('close', cerrar);
  async function consultar() {
    try {
      if (ciclos++ % 10 === 0) await autorizar();
      const actual = await revision(empresaId);
      if (terminado) return;
      if (actual !== anterior) { res.write(`event: cambio\ndata: ${JSON.stringify({ revision: actual })}\n\n`); anterior = actual; }
      else res.write(': conectado\n\n');
      temporizador = setTimeout(consultar, 1500);
    } catch (e) {
      console.error('[sincronizacion] Canal interrumpido:', e.status || e.code || 'ERROR');
      cerrar(); res.end();
    }
  }
  await consultar();
}
module.exports = { revision, emitir };
