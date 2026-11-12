// Ejecución aislada de Gestión de Planillas en escritorio / móvil.
module.exports = function (config) {
  require('./karma.conf')(config);
  const ancho = Number(process.env.GESTION_ANCHO || 1366);
  config.set({
    browsers: ['GestionHeadless'],
    customLaunchers: { GestionHeadless: { base: 'ChromeHeadless', flags: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', `--window-size=${ancho},900`] } },
    reporters: ['dots'], singleRun: true, autoWatch: false,
  });
};
