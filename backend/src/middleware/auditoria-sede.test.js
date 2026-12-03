const { EventEmitter } = require('node:events');
jest.mock('../config/prisma-client', () => ({ usuario: { findUnique: jest.fn() }, eventoTrazabilidad: { create: jest.fn() } }));
jest.mock('../config/servidor-principal-local', () => ({
  esSesionPrincipal: req => {
    req ||= require('./contexto-solicitud').solicitudActual();
    return req?.usuario?.establecimientoId === -1 && req.usuario.alcanceDatos === 'global_local';
  }
}));
const prisma = require('../config/prisma-client');
const { auditoria } = require('./auditoria');
const { crearMiddlewareSede } = require('./sede-afiliacion');
const { contextoSolicitud, solicitudActual } = require('./contexto-solicitud');

function solicitud(id, sede, extra = {}) {
  return { method: 'POST', originalUrl: '/api/personas', ip: '127.0.0.1',
    usuario: { id, establecimientoId: sede }, ...extra };
}
function preparar(req) {
  const res = new EventEmitter(); res.statusCode = 200;
  contextoSolicitud(req, res, () => auditoria(req, res, () => {}));
  return res;
}
beforeEach(() => {
  jest.clearAllMocks();
  prisma.usuario.findUnique.mockImplementation(async ({ where }) => ({ nombre: 'PRUEBA', apellido: String(where.id) }));
});
test('finish emitido fuera de AsyncLocalStorage conserva la sede autenticada', async () => {
  const middleware = crearMiddlewareSede(prisma), req = solicitud(9001, 16);
  const resultado = new Promise((resolve, reject) => prisma.eventoTrazabilidad.create.mockImplementation(args =>
    middleware({ model: 'EventoTrazabilidad', action: 'create', args }, async p => {
      expect(solicitudActual()).toBe(req); resolve(p.args.data); return p.args.data;
    }).catch(reject)));
  const res = preparar(req);
  expect(solicitudActual()).toBeNull();
  res.emit('finish');
  expect(await resultado).toMatchObject({ sedeId: 16 });
});
test('dos respuestas emitidas fuera del router no mezclan sedes', async () => {
  const middleware = crearMiddlewareSede(prisma), vistas = [];
  let terminar;
  const terminado = new Promise(resolve => { terminar = resolve; });
  prisma.eventoTrazabilidad.create.mockImplementation(args => middleware({ model: 'EventoTrazabilidad', action: 'create', args }, async p => {
    vistas.push([solicitudActual().usuario.id, p.args.data.sedeId]);
    if (vistas.length === 2) terminar();
  }));
  const a = preparar(solicitud(9002, 16)), b = preparar(solicitud(9003, 27));
  b.emit('finish'); a.emit('finish'); await terminado;
  expect(vistas.sort((x, y) => x[0] - y[0])).toEqual([[9002, 16], [9003, 27]]);
});
test('la auditoría global del principal mantiene NULL sin permitir altas de negocio', async () => {
  const middleware = crearMiddlewareSede(prisma), req = solicitud(9004, -1);
  req.usuario.alcanceDatos = 'global_local';
  let dato;
  await contextoSolicitud(req, {}, async () => {
    await middleware({ model: 'EventoTrazabilidad', action: 'create', args: { data: {} } }, async p => { dato = p.args.data; });
    await expect(middleware({ model: 'Persona', action: 'create', args: { data: {} } }, async () => {})).rejects.toMatchObject({ status: 401 });
  });
  expect(dato).toEqual({ sedeId: null });
});
test('una respuesta fallida no genera una auditoría de operación exitosa', () => {
  const res = preparar(solicitud(9005, 16)); res.statusCode = 409; res.emit('finish');
  expect(prisma.eventoTrazabilidad.create).not.toHaveBeenCalled();
});
