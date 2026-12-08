// Starts the existing frontend/backend with hidden windows and project-local logs.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
require('./preparar-entorno-frontend.cjs')();
const root = path.resolve(__dirname, '..');
const local = path.join(root, '.local');
fs.mkdirSync(local, { recursive: true });

async function ready(url) {
  try {
    const response = await fetch(url, { headers: { accept: 'text/html,application/json' }, signal: AbortSignal.timeout(1500) });
    return response.ok;
  } catch { return false; }
}

async function start(name, cwd, args, url) {
  if (await ready(url)) {
    console.log(`${name} ya responde en ${url}`);
    return;
  }
  const log = fs.openSync(path.join(local, `${name}.log`), 'a');
  const child = spawn(process.execPath, args, {
    cwd, detached: true, windowsHide: true, stdio: ['ignore', log, log],
    env: name === 'backend' ? { ...process.env, PORTAL_ACCESOS_DEMO: '1' } : process.env
  });
  child.on('error', error => console.error(`${name}: ${error.message}`));
  child.unref();
  fs.closeSync(log);
  if (child.pid) fs.writeFileSync(path.join(local, `${name}.pid`), String(child.pid));
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    if (await ready(url)) {
      console.log(`${name} disponible: ${url}`);
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 1500));
  }
  throw new Error(`${name} no respondió. Revisar .local/${name}.log`);
}

(async () => {
  await start('backend', path.join(root, 'backend'), ['src/server.js'], 'http://localhost:3011/api/health');
  await start('frontend', path.join(root, 'frontend'), [
    'node_modules/@angular/cli/bin/ng.js', 'serve', '--host', '127.0.0.1', '--port', '4211'
  ], 'http://localhost:4211/portal-empleador');
  console.log('Portal: http://localhost:4211/portal-empleador');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
