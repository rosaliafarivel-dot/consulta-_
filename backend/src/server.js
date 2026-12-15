const app = require('./app');
const { createServer } = require('node:http');
const { instalar } = require('./modules/fichaje/fichaje.socket');
const env = require('./config/env');

function iniciarTareasCotizaciones() {
  if (process.env.NODE_ENV === 'test') return;
  require('./modules/cotizaciones/notificaciones-mora/notificaciones-mora.scheduler').iniciar();
  if (process.env.COTIZACIONES_TAREAS_AUTO !== 'true') return;
  const ufv = require('./services/ufv.service');
  const informarError = error => console.error('[UFV]', error.message);
  require('node-cron').schedule('0 2 10 * *', () => ufv.sincronizarMesCompletoBCB().catch(informarError),
    { timezone: 'America/La_Paz' });
  ufv.verificarYCompletarMesActual().catch(informarError);
  require('./modules/cotizaciones/mora.scheduler').iniciarCortesMora();
}

async function iniciar() {
  await require('./modules/cotizaciones/autoria-portal.service').verificarEnInicio()
    .catch(error => console.warn('[Portal del empleador]', error.message));
  const principal = require('./config/servidor-principal-local');
  const estadoSql = await principal.cargarDesdeBase(require('./config/prisma-client'));
  if (estadoSql.estado === 'no_se_pudo_leer') console.warn('No se pudo leer la configuración SQL de Servidor principal; revise permisos y conexión.');
  const servidor = createServer(app);
  instalar(servidor);
  servidor.listen(env.port, () => {
    iniciarTareasCotizaciones();
    console.log(`Integra backend escuchando en http://localhost:${env.port}`);
  });
}
iniciar().catch(() => { console.error('No se pudo iniciar INTEGRA. Revise la configuración del servicio.'); process.exitCode = 1; });
