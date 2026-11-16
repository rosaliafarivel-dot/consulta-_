const express = require('express');
const request = require('supertest');
const multer = require('multer');
const { errorHandler } = require('./error-handler');
const ApiError = require('../utils/api-error');

describe('Errores de entrada HTTP', () => {
  let app, log;
  beforeEach(() => {
    log = jest.spyOn(console, 'error').mockImplementation(() => {});
    app = express();
    app.use(express.json({ limit: 100 }));
    app.post('/json', (req, res) => res.json({ data: req.body }));
    const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10, files: 1 } });
    app.post('/archivo', upload.single('archivo'), (req, res) => res.json({ data: { ok: true } }));
    app.get('/regla', (req, res, next) => next(new ApiError(409, 'conflicto', 'Revise la versión.')));
    app.get('/interno', (req, res, next) => next(new Error('Detalle privado')));
    app.use(errorHandler);
  });
  afterEach(() => log.mockRestore());

  test('JSON malformado devuelve 400 sin registrar el cuerpo enviado', async () => {
    const r = await request(app).post('/json').set('Content-Type', 'application/json').send('{"clave":"privada",');
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('json_invalido');
    expect(JSON.stringify(r.body)).not.toContain('privada');
    expect(log).not.toHaveBeenCalled();
  });

  test('JSON por encima del límite devuelve 413', async () => {
    const r = await request(app).post('/json').send({ contenido: 'a'.repeat(101) });
    expect(r.status).toBe(413);
    expect(r.body.error.code).toBe('solicitud_demasiado_grande');
    expect(log).not.toHaveBeenCalled();
  });

  test('archivo por encima del límite devuelve 413', async () => {
    const r = await request(app).post('/archivo').attach('archivo', Buffer.alloc(11), 'prueba.xlsx');
    expect(r.status).toBe(413);
    expect(r.body.error.code).toBe('archivo_demasiado_grande');
    expect(log).not.toHaveBeenCalled();
  });

  test('campo de archivo inesperado devuelve 400', async () => {
    const r = await request(app).post('/archivo').attach('otro', Buffer.from('qa'), 'prueba.xlsx');
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('archivo_invalido');
  });

  test('conserva los conflictos del negocio', async () => {
    const r = await request(app).get('/regla');
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('conflicto');
  });

  test('errores internos conservan 500 y no exponen detalles privados', async () => {
    const r = await request(app).get('/interno');
    expect(r.status).toBe(500);
    expect(r.body.error.code).toBe('internal_error');
    expect(JSON.stringify(r.body)).not.toContain('Detalle privado');
    expect(log).toHaveBeenCalledTimes(1);
  });
});
