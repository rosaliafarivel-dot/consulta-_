const cron = require('node-cron');
const app = require('./app');
const env = require('./config/env');
const UfvService = require('./services/ufv.service');
const notificacionesMora = require('./modules/cotizaciones/notificaciones-mora/notificaciones-mora.scheduler');
const { iniciarCortesMora } = require('./modules/cotizaciones/mora.scheduler');

// ============================================================================
// 1. CONFIGURACIÓN DEL CRON MENSUAL DE UFVs (BCB)
// ============================================================================
// Ejecutar únicamente el día 10 de cada mes a las 02:00 AM
cron.schedule('0 2 10 * *', async () => {
  console.log('[CRON MENSUAL] Día 10 detectado: Descargando lote mensual de UFVs desde el BCB...');
  try {
    await UfvService.sincronizarMesCompletoBCB();
  } catch (error) {
    console.error('[CRON MENSUAL] Error al descargar lote de UFVs del BCB:', error.message);
  }
});

app.listen(env.port, () => {
  console.log(`Integra backend escuchando en http://localhost:${env.port}`);

  // ==========================================================================
  // 3. REGLA DE CONTINGENCIA AL INICIO DEL SERVIDOR:
  // ==========================================================================
  // Si el servidor estuvo apagado el día 10 o faltan registros para el mes
  // corriente, verifica y dispara la sincronización automáticamente en segundo plano.
  // Barrido automatico de notificaciones de mora (solo si NOTIFICACIONES_MORA_AUTO=true).
  notificacionesMora.iniciar();
  if (process.env.NODE_ENV !== 'test') iniciarCortesMora();

  UfvService.verificarYCompletarMesActual().catch((err) => {
    console.error('[CONTINGENCIA UFV] Error en verificación de inicio:', err.message);
  });
});
