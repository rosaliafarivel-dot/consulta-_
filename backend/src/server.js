const http = require('http');
const cron = require('node-cron');
const app = require('./app');
const env = require('./config/env');
const UfvService = require('./services/ufv.service');
const notificacionesMora = require('./modules/cotizaciones/notificaciones-mora/notificaciones-mora.scheduler');
const { iniciarCortesMora } = require('./modules/cotizaciones/mora.scheduler');
const fichajeSocket = require('./modules/fichaje/fichaje.socket');

cron.schedule('0 2 10 * *', async () => {
  console.log('[CRON MENSUAL] Día 10 detectado: Descargando lote mensual de UFVs desde el BCB...');
  try {
    await UfvService.sincronizarMesCompletoBCB();
  } catch (error) {
    console.error('[CRON MENSUAL] Error al descargar lote de UFVs del BCB:', error.message);
  }
});

async function iniciar() {
  const principal = require('./config/servidor-principal-local');
  const estadoSql = await principal.cargarDesdeBase(require('./config/prisma-client'));
  if (estadoSql.estado === 'no_se_pudo_leer') console.warn('No se pudo leer la configuración SQL de Servidor principal; revise permisos y conexión.');
  const servidor = http.createServer(app);
  fichajeSocket.instalar(servidor);
  servidor.listen(env.port, () => {
    console.log(`Integra backend escuchando en http://localhost:${env.port}`);
    notificacionesMora.iniciar();
    if (process.env.NODE_ENV !== 'test') iniciarCortesMora();
    UfvService.verificarYCompletarMesActual().catch((err) => {
      console.error('[CONTINGENCIA UFV] Error en verificación de inicio:', err.message);
    });
  });
}
iniciar().catch(() => { console.error('No se pudo iniciar INTEGRA. Revise la configuración del servicio.'); process.exitCode = 1; });
