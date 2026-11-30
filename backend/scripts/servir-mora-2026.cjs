const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { root } = require('./demo-base-util.cjs');
const { carpeta, cargarEntorno } = require('./mora-2026-base.cjs');

cargarEntorno();
const datos = JSON.parse(fs.readFileSync(path.join(carpeta, 'resultado.json'), 'utf8'));
assert.equal(datos.base, process.env.QA_MORA_DB, 'Primero genere los escenarios de esta base.');
const api = require('../src/app');
const { iniciarCortesMora } = require('../src/modules/cotizaciones/mora.scheduler');
const www = path.join(root, 'integra/www');
assert(fs.existsSync(path.join(www, 'index.html')), 'Primero compile el frontend de INTEGRA.');

const sitio = express();
sitio.use((req, res, next) => req.path.startsWith('/api/') ? api(req, res, next) : next());
sitio.use(express.static(www));
sitio.get('*', (req, res) => res.sendFile(path.join(www, 'index.html')));
sitio.listen(Number(process.env.PORT), '127.0.0.1', () => {
  console.log('INTEGRA Mora 2026 disponible en http://127.0.0.1:' + process.env.PORT);
  iniciarCortesMora();
});
