const app = require('./app');
const { createServer } = require('node:http');
const { instalar } = require('./modules/fichaje/fichaje.socket');
const env = require('./config/env');

async function iniciar() {
  const principal = require('./config/servidor-principal-local');
  const estadoSql = await principal.cargarDesdeBase(require('./config/prisma-client'));
  if (estadoSql.estado === 'no_se_pudo_leer') console.warn('No se pudo leer la configuración SQL de Servidor principal; revise permisos y conexión.');
  const servidor = createServer(app);
  instalar(servidor);
  servidor.listen(env.port, () => {
    console.log(`Integra backend escuchando en http://localhost:${env.port}`);
  });
}
iniciar().catch(() => { console.error('No se pudo iniciar INTEGRA. Revise la configuración del servicio.'); process.exitCode = 1; });
