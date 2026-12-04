const path = require('node:path');
const express = require('express');
const { comprobarBaseQa, leerAccesos } = require('./portal-qa-accesos.cjs');

require('dotenv').config({ path: path.join(__dirname, '../.env') });
comprobarBaseQa(process.env.DATABASE_URL);
const api = require('../src/app');
const app = express();
const www = path.resolve(__dirname, '../../frontend/www');

app.get('/portal-qa.local.json', (req, res) => {
  if (!['127.0.0.1', 'localhost'].includes(req.hostname) || req.get('Sec-Fetch-Site') === 'cross-site') {
    return res.sendStatus(404);
  }
  return res.set('Cache-Control', 'no-store').json(leerAccesos());
});
app.use((req, res, next) => req.path.startsWith('/api/') ? api(req, res, next) : next());
app.use(express.static(www));
app.get('*', (req, res) => res.sendFile(path.join(www, 'index.html')));
app.listen(4326, '127.0.0.1', () => console.log('Portal QA en http://127.0.0.1:4326/portal-empleador'));
