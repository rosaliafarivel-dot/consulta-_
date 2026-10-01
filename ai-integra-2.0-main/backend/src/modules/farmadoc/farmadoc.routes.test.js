process.env.JWT_SECRET = 'secreto-de-prueba';
process.env.DATABASE_URL = 'postgres://x';

jest.mock('../../config/prisma-client', () => ({
  farmadocPermiso: { findMany: jest.fn() },
  farmadocPerfil: { findUnique: jest.fn() },
  farmadocMovimiento: { findMany: jest.fn(), findUnique: jest.fn() },
  farmadocSucursal: { findMany: jest.fn(), findUnique: jest.fn() },
  farmadocNotificacion: { count: jest.fn(), findMany: jest.fn() },
}));

const http = require('http');
const express = require('express');
const jwt = require('jsonwebtoken');
const prisma = require('../../config/prisma-client');
const { errorHandler } = require('../../middleware/error-handler');
const farmadocRoutes = require('./farmadoc.routes');

let server;
let base;
const token = (rolCodigo = 'farmaceutico', rolId = 4, sub = 10) => jwt.sign({ sub, rolId, rolCodigo }, 'secreto-de-prueba');
const pedir = (ruta, { rol, metodo = 'GET', sinToken = false } = {}) =>
  fetch(base + ruta, { method: metodo, headers: sinToken ? {} : { Authorization: `Bearer ${token(...(rol ?? []))}` } });

beforeAll((done) => {
  const app = express();
  app.use(express.json());
  app.use('/api/farmadoc', farmadocRoutes);
  app.use(errorHandler);
  server = http.createServer(app).listen(0, () => { base = `http://127.0.0.1:${server.address().port}/api/farmadoc`; done(); });
});
afterAll(() => new Promise((ok) => { server.closeAllConnections?.(); server.close(() => ok()); }));

beforeEach(() => {
  jest.clearAllMocks();
  prisma.farmadocPerfil.findUnique.mockResolvedValue({ sucursalId: 4, debeCambiarPassword: false });
  prisma.farmadocPermiso.findMany.mockResolvedValue([
    { modulo: 'movimientos', ver: true, crear: true, editar: false, eliminar: false },
  ]);
});

describe('router /api/farmadoc', () => {
  it('sin token responde 401', async () => {
    const r = await pedir('/permisos/mis', { sinToken: true });
    expect(r.status).toBe(401);
  });

  it('GET /permisos/mis devuelve la matriz del rol y la sucursal asignada', async () => {
    const r = await pedir('/permisos/mis');
    const { data } = await r.json();
    expect(r.status).toBe(200);
    expect(data).toMatchObject({ rol: 'farmaceutico', sucursal_id: 4, ver_todos: false });
    expect(data.permisos.movimientos).toEqual({ ver: true, crear: true, editar: false, eliminar: false });
    expect(data.permisos.reportes.ver).toBe(false);
  });

  it('un rol sin permiso sobre el módulo recibe 403 (reportes, pendientes, organización)', async () => {
    for (const ruta of ['/reportes/dashboard', '/reportes/exportar', '/movimientos/pendientes', '/departamentos', '/roles']) {
      const r = await pedir(ruta);
      expect(r.status).toBe(403);
    }
  });

  it('/movimientos/pendientes y /movimientos/historial NO se confunden con /movimientos/:id', async () => {
    prisma.farmadocPermiso.findMany.mockResolvedValue([{ modulo: 'movimientos', ver: true, crear: true, editar: true, eliminar: false }]);
    prisma.farmadocMovimiento.findMany.mockResolvedValue([]);
    prisma.farmadocSucursal.findMany.mockResolvedValue([]);
    prisma.farmadocSucursal.findUnique.mockResolvedValue({ id: 4, nombre: 'Santa Cruz' });
    const pend = await pedir('/movimientos/pendientes');
    expect(pend.status).toBe(200);
    expect((await pend.json()).data).toEqual([]);
    const hist = await pedir('/movimientos/historial?anio=2026');
    expect(hist.status).toBe(200);
    expect((await hist.json()).data).toMatchObject({ anio: 2026, movimientos: [] });
    expect(prisma.farmadocMovimiento.findUnique).not.toHaveBeenCalled(); // jamás entró a /:id
  });

  it('GET /movimientos/:id inexistente responde 404 con el formato de error de Integra', async () => {
    prisma.farmadocMovimiento.findUnique.mockResolvedValue(null);
    const r = await pedir('/movimientos/999');
    expect(r.status).toBe(404);
    expect((await r.json()).error).toMatchObject({ code: 'no_encontrado' });
  });

  it('un movimiento de OTRA sucursal no se puede ver (403) para un encargado', async () => {
    prisma.farmadocMovimiento.findUnique.mockResolvedValue({
      id: 7, sucursalId: 9, creadoPorId: 77, estado: 'validado', lineas: [], sucursal: { nombre: 'Otra', departamento: { nombre: 'D' } },
      creadoPor: null, validadoPor: null,
    });
    const r = await pedir('/movimientos/7');
    expect(r.status).toBe(403);
  });

  it('las notificaciones sólo exigen sesión y devuelven únicamente las del usuario', async () => {
    prisma.farmadocNotificacion.count.mockResolvedValue(2);
    prisma.farmadocNotificacion.findMany.mockResolvedValue([]);
    const r = await pedir('/notificaciones/resumen');
    expect(r.status).toBe(200);
    expect(prisma.farmadocNotificacion.count.mock.calls[0][0]).toEqual({ where: { usuarioId: 10, leida: false } });
  });

  it('el admin de Integra accede a todo sin filas en farmadoc_permisos', async () => {
    prisma.farmadocPermiso.findMany.mockResolvedValue([]);
    prisma.farmadocSucursal.findMany.mockResolvedValue([]);
    prisma.farmadocMovimiento.findMany.mockResolvedValue([]);
    const r = await pedir('/movimientos/pendientes', { rol: ['admin', 1, 1] });
    expect(r.status).toBe(200);
  });
});
