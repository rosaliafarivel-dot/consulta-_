jest.mock('../../config/prisma-client', () => ({
  loteDesvinculacion: { findMany: jest.fn(), findUnique: jest.fn() },
}));
jest.mock('../../middleware/auth-jwt', () => ({
  authJwt: (req, res, next) => next(),
  requireRole: () => (req, res, next) => next(),
}));

const express = require('express');
const request = require('supertest');
const prisma = require('../../config/prisma-client');
const app = express().use('/lotes', require('./lotes.routes'));

it('identifica los casos tardíos del empleador en listado y detalle sin calcular importes', async () => {
  const lote = {
    id: 42, empresaId: 8, procesadoEn: new Date('2026-02-02T02:00:00Z'),
    detalles: [
      { id: 1, fechaDesvinculacion: new Date('2026-01-01') },
      { id: 2, fechaDesvinculacion: new Date('2026-01-02') },
    ],
  };
  prisma.loteDesvinculacion.findMany.mockResolvedValue([lote]);
  prisma.loteDesvinculacion.findUnique.mockResolvedValue(lote);
  const listado = await request(app).get('/lotes?empresaId=8').expect(200);
  const detalle = await request(app).get('/lotes/42').expect(200);
  expect(prisma.loteDesvinculacion.findMany.mock.calls[0][0].where).toEqual({ empresaId: 8 });
  expect(listado.body.data[0]).toEqual(detalle.body.data);
  expect(detalle.body.data.detalles).toEqual(lote.detalles.map(d => ({
    ...d, fechaDesvinculacion: d.fechaDesvinculacion.toISOString(), fueraDePlazo: d.id === 1,
  })));
});
