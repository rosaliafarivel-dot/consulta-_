const express = require('express');
const request = require('supertest');
const { controlarEmision, autorizarPdf } = require('./control-emision');
const { errorHandler } = require('../../middleware/error-handler');

test.each(['mime', 'firma', 'nombre', 'stream'])('bloquea un PDF sin registro detectado por %s', async mecanismo => {
  const app = express();
  app.use(controlarEmision);
  app.get('/archivo', (_req, res) => {
    if (mecanismo === 'mime') res.type('application/pdf');
    if (mecanismo === 'nombre') res.attachment('archivo.pdf');
    if (mecanismo === 'stream') {
      res.type('application/pdf');
      res.write(Buffer.from('%PDF-1.4'));
      res.end();
      return;
    }
    res.send(Buffer.from(mecanismo === 'nombre' ? 'archivo' : '%PDF-1.4'));
  });
  app.use(errorHandler);
  const respuesta = await request(app).get('/archivo');
  expect(respuesta.status).toBe(409);
  expect(respuesta.body.error.code).toBe('emision_sin_trazabilidad');
});

test.each(['OFICIAL', 'BORRADOR', 'HISTORICO', 'RECIBIDO'])('entrega la clasificación autorizada %s', async categoria => {
  const app = express();
  app.use(controlarEmision);
  app.get('/archivo', (_req, res) => {
    autorizarPdf(res, categoria);
    res.type('application/pdf').send(Buffer.from('%PDF-1.4'));
  });
  const respuesta = await request(app).get('/archivo');
  expect(respuesta.status).toBe(200);
  expect(respuesta.body.toString()).toBe('%PDF-1.4');
});
