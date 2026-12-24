jest.mock('../../config/prisma-client', () => ({
  transicionIncapacidad: { groupBy: jest.fn(), count: jest.fn(), findMany: jest.fn(), create: jest.fn() },
  eventoTrazabilidad: { groupBy: jest.fn(), count: jest.fn(), findMany: jest.fn() },
  certificadoIncapacidad: { findUnique: jest.fn() }, usuario: { findMany: jest.fn() }, rol: { findMany: jest.fn() },
}));
const db = require('../../config/prisma-client');
const { listar, listarUsuarios, registrarImpresion } = require('./historial.service');
const periodo = { desde: '2026-12-01', hasta: '2026-12-23' };
const certificado = { numeroCertificado: 'CIT-1', persona: { nombres: 'Luz', primerApellido: 'Peña', segundoApellido: null } };

beforeEach(() => {
  jest.clearAllMocks();
  db.transicionIncapacidad.groupBy.mockResolvedValue([{ usuarioId: 5 }]);
  db.usuario.findMany.mockResolvedValue([{ id: 5, nombre: 'Ana ', apellido: 'Núñez', rol: { nombre: 'Administrador' } }]);
  db.rol.findMany.mockResolvedValue([{ codigo: 'admin', nombre: 'Administrador' }]);
  db.eventoTrazabilidad.groupBy.mockResolvedValue([{ usuario: 'Ana  Núñez' }]);
  db.transicionIncapacidad.count.mockResolvedValue(1);
  db.eventoTrazabilidad.count.mockResolvedValue(1);
  db.transicionIncapacidad.findMany.mockResolvedValue([{ id: 1, accion: 'CORRECCION_JUSTIFICADA', usuarioId: 5, usuario: 'Usuario del sistema',
    rol: 'admin', fechaHora: new Date('2026-12-23T20:00:00Z'), certificado,
    observacion: JSON.stringify({ justificacion: 'Fecha equivocada', antes: { diagnosticoTexto: 'Reservado' } }) }]);
  // 21:30 del 23 en Bolivia: la bitácora la guarda con fecha 24 (UTC).
  db.eventoTrazabilidad.findMany.mockResolvedValue([{ id: 9, fecha: new Date('2026-12-24T00:00:00Z'), hora: '21:30', usuario: 'Ana  Núñez' }]);
});

test('une certificados e informes, con el nombre real y sin datos clínicos', async () => {
  const r = await listar(periodo);
  expect(r.total).toBe(2);
  expect(r.filas.map(f => [f.accion, f.usuario, f.fechaHora.toISOString()])).toEqual([
    ['Generó un informe de vigencia', 'Ana Núñez', '2026-12-24T01:30:00.000Z'],
    ['Corrigió el certificado', 'Ana Núñez', '2026-12-23T20:00:00.000Z'],
  ]);
  expect(r.filas[1]).toMatchObject({ rol: 'Administrador', certificado: 'CIT-1', asegurado: 'Peña Luz', detalle: 'Fecha equivocada' });
  expect(JSON.stringify(r)).not.toContain('Reservado');
});

test('filtra por usuario, acción y días completos de Bolivia', async () => {
  const r = await listar({ ...periodo, usuario: 'Ana Núñez', accion: 'emitir' });
  expect(db.transicionIncapacidad.findMany.mock.calls[0][0].where).toEqual({ accion: 'emitir', OR: [{ usuarioId: 5 }],
    fechaHora: { gte: new Date('2026-12-01T04:00:00Z'), lt: new Date('2026-12-24T04:00:00Z') } });
  expect(db.eventoTrazabilidad.findMany).not.toHaveBeenCalled();
  expect(r.total).toBe(1);
});

test('muestra a cada usuario una sola vez, con su total y su última actividad', async () => {
  const conTotales = { transicionIncapacidad: [{ usuarioId: 5, _count: { _all: 3 }, _max: { fechaHora: new Date('2026-12-23T20:00:00Z') } }],
    eventoTrazabilidad: [{ usuario: 'Ana  Núñez', _count: { _all: 2 }, _max: { id: 9 } }] };
  for (const [modelo, filas] of Object.entries(conTotales)) {
    const previo = await db[modelo].groupBy();
    db[modelo].groupBy.mockImplementation(async args => (args._count ? filas : previo));
  }
  expect((await listarUsuarios(periodo)).usuarios).toEqual([
    { usuario: 'Ana Núñez', rol: 'Administrador', total: 5, ultima: new Date('2026-12-24T01:30:00.000Z') },
  ]);
});

test('no mezcla a dos personas con el mismo nombre', async () => {
  db.transicionIncapacidad.groupBy.mockImplementation(async args => [5, 6].map(usuarioId => ({ usuarioId, ...(args._count ? { _count: { _all: 1 }, _max: { fechaHora: new Date('2026-12-10T12:00:00Z') } } : {}) })));
  db.usuario.findMany.mockResolvedValue([5, 6].map(id => ({ id, nombre: 'Ana', apellido: 'Núñez', rol: null })));
  const r = await listarUsuarios({ ...periodo, accion: 'emitir' });
  expect(r.usuarios.map(u => u.usuario)).toEqual(['Ana Núñez (n.º 5)', 'Ana Núñez (n.º 6)']);
});

test('rechaza fechas y acciones inválidas', async () => {
  await expect(listar({})).rejects.toMatchObject({ code: 'fecha_invalida' });
  await expect(listar({ desde: '2026-02-31', hasta: '2026-03-01' })).rejects.toMatchObject({ code: 'fecha_invalida' });
  await expect(listar({ desde: '2026-12-02', hasta: '2026-12-01' })).rejects.toMatchObject({ code: 'periodo_invalido' });
  await expect(listar({ ...periodo, accion: 'constructor' })).rejects.toMatchObject({ code: 'accion_invalida' });
});

test('anota la impresión sin cambiar el estado y no admite borradores', async () => {
  const req = { usuario: { id: 5, rolCodigo: 'admin' }, ip: '::1' };
  db.certificadoIncapacidad.findUnique.mockResolvedValue({ id: 1, estado: 'EMITIDA' });
  await registrarImpresion('1', req);
  expect(db.transicionIncapacidad.create.mock.calls[0][0].data).toMatchObject({ accion: 'imprimir', estadoAnterior: 'EMITIDA', estadoNuevo: 'EMITIDA', usuarioId: 5 });
  db.certificadoIncapacidad.findUnique.mockResolvedValue({ id: 1, estado: 'BORRADOR' });
  await expect(registrarImpresion('1', req)).rejects.toMatchObject({ code: 'certificado_no_imprimible' });
});
