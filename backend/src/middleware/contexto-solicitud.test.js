const express = require('express');
const http = require('http');
const { contextoSolicitud, actorActual } = require('./contexto-solicitud');

describe('contexto-solicitud', () => {
  it('fuera de una solicitud no hay actor', () => {
    expect(actorActual()).toEqual({ usuarioId: null, ip: '' });
  });

  it('dentro de una solicitud, y tras varios await, devuelve el usuario que authJwt puso después en req', async () => {
    const app = express();
    app.use(contextoSolicitud);
    app.use((req, res, next) => { req.usuario = { id: 42 }; next(); }); // lo que haría authJwt más adelante
    app.get('/x', async (req, res) => {
      await new Promise((r) => setTimeout(r, 5));
      await Promise.resolve();
      res.json(actorActual());
    });
    const server = http.createServer(app);
    await new Promise((r) => server.listen(0, r));
    const { port } = server.address();
    const [a, b] = await Promise.all([1, 2].map(() => new Promise((resolve, reject) => {
      http.get({ port, path: '/x' }, (res) => { let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => resolve(JSON.parse(d))); }).on('error', reject);
    })));
    server.close();
    expect(a.usuarioId).toBe(42);
    expect(b.usuarioId).toBe(42);
    expect(typeof a.ip).toBe('string');
    expect(a.ip).not.toBe('');
  });

  it('las solicitudes simultáneas no se mezclan entre sí', async () => {
    const app = express();
    app.use(contextoSolicitud);
    app.use((req, res, next) => { req.usuario = { id: Number(req.query.u) }; next(); });
    app.get('/y', async (req, res) => {
      await new Promise((r) => setTimeout(r, 10 - Number(req.query.u)));
      res.json(actorActual());
    });
    const server = http.createServer(app);
    await new Promise((r) => server.listen(0, r));
    const { port } = server.address();
    const ids = [1, 2, 3, 4, 5, 6];
    const respuestas = await Promise.all(ids.map((u) => new Promise((resolve, reject) => {
      http.get({ port, path: `/y?u=${u}` }, (res) => { let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => resolve(JSON.parse(d).usuarioId)); }).on('error', reject);
    })));
    server.close();
    expect(respuestas).toEqual(ids);
  });
});
