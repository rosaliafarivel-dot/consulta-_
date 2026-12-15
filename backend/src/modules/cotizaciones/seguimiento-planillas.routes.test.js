jest.mock('../modulos/modulos.service', () => ({ listarModulos: jest.fn(async ({ rolId }) => rolId === 1 ? [{ mdl_ruta: '/cotizaciones' }] : []) }));
jest.mock('../../config/prisma-client', () => ({ empresa: { findMany: jest.fn() } }));
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const prisma = require('../../config/prisma-client');
const { general } = require('./cotizaciones.routes');
const app = express();
app.use('/api/cotizaciones', general);
app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.message }));
const token = jwt.sign({ sub: 1, rolId: 1, rolCodigo: 'ADMIN' }, env.jwtSecret);
test('seguimiento requiere autenticación', async () => {
  const res = await request(app).get('/api/cotizaciones/planillas/seguimiento');
  expect(res.status).toBe(401);
});
test('la ruta de seguimiento precede a :id y devuelve búsqueda global paginada', async () => {
  prisma.empresa.findMany.mockResolvedValue([{ id: 123, razonSocial: 'Empresa real', nit: '98765', planillasSalarios: [], matrizAportes: [] }]);
  const res = await request(app).get('/api/cotizaciones/planillas/seguimiento?q=REAL&categoria=TODAS').set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(200);
  expect(res.body.data).toMatchObject({ total: 1, pagina: 1, resumen: { empresas: 1, AL_DIA: 0 } });
});
test('los errores de base de datos se devuelven al cliente', async () => {
  prisma.empresa.findMany.mockRejectedValueOnce(new Error('Base no disponible'));
  expect((await request(app).get('/api/cotizaciones/planillas/seguimiento').set('Authorization', `Bearer ${token}`)).status).toBe(500);
});
