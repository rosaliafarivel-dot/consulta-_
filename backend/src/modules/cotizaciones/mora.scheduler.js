const cron = require('node-cron');
const detalleMora = require('./detalle-mora.service');

function iniciarCortesMora() {
  const ejecutar = async () => {
    if (process.env.MORA_ESCALAMIENTO_AUTO === '0') return;
    try {
      await detalleMora.avanzarEtapasAutomaticas();
      await detalleMora.actualizarTodas();
    } catch (error) {
      console.error('[MORA] No se completó el corte diario:', error.message);
    }
  };
  const tarea = cron.schedule('5 0 * * *', ejecutar, { timezone: 'America/La_Paz', noOverlap: true });
  if (process.env.MORA_ESCALAMIENTO_AUTO !== '0') void ejecutar();
  return tarea;
}

module.exports = { iniciarCortesMora };
