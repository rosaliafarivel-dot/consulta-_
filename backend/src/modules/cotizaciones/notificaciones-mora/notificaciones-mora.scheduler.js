/** Programador del barrido automático. Desactivado por defecto y siempre en NODE_ENV=test. */
const habilitado = () => process.env.NOTIFICACIONES_MORA_AUTO === 'true' && process.env.NODE_ENV !== 'test';
const intervaloMs = () => Math.max(1, Number(process.env.NOTIFICACIONES_MORA_INTERVALO_MIN) || 60) * 60000;

function iniciar() {
  if (!habilitado()) return null;
  const servicio = require('./notificaciones-mora.service');
  let enCurso = false;
  const ejecutar = async () => {
    if (enCurso) return;
    enCurso = true;
    try {
      const r = await servicio.ejecutarNotificacionesAutomaticas({});
      console.log(`[NOTIF MORA] evaluadas=${r.evaluadas} enviadas=${r.enviadas} simuladas=${r.simuladas} duplicadas=${r.omitidasPorDuplicado} fallidas=${r.fallidas}`);
    } catch (error) {
      console.error('[NOTIF MORA] Error en barrido automático:', error.message);
    } finally { enCurso = false; }
  };
  const timer = setInterval(ejecutar, intervaloMs());
  timer.unref();
  console.log(`[NOTIF MORA] Barrido automático activo cada ${intervaloMs() / 60000} min.`);
  return timer;
}

module.exports = { iniciar, habilitado, intervaloMs };
