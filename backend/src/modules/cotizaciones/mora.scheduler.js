const cron = require('node-cron');
const detalleMora = require('./detalle-mora.service');

function iniciarCortesMora() {
  const ejecutar = async () => {
    try {
      await detalleMora.avanzarEtapasAutomaticas();
      await detalleMora.actualizarTodas();
    } catch (error) {
      console.error('[MORA] No se completó el corte diario:', error.message);
    }
  };
  const tarea = cron.schedule('5 0 * * *', ejecutar, { timezone: 'America/La_Paz', noOverlap: true });
  void ejecutar();
  return tarea;
}

module.exports = { iniciarCortesMora };
