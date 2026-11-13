// Ejecutar desde integra/: npm --prefix ../backend run test:integration
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
require('dotenv').config({ path: path.join(root, '.env') });
let url;
try { url = new URL(process.env.DATABASE_URL); } catch { throw new Error('Configure DATABASE_URL para PostgreSQL local de pruebas.'); }
if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Las pruebas de integración sólo admiten PostgreSQL local.');
const result = spawnSync(process.execPath, [require.resolve('jest/bin/jest'), '--runInBand', ...process.argv.slice(2)], {
  cwd: root, stdio: 'inherit', windowsHide: true,
  env: { ...process.env, GESTION_INTEGRATION: '1' },
});
if (result.error) throw result.error;
process.exit(result.status ?? 1);
