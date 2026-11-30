jest.mock('../../config/prisma-client', () => ({
  farmadocDepartamento: { findMany: jest.fn() },
  farmadocSucursal: { findMany: jest.fn() },
  farmadocMovimiento: { findMany: jest.fn() },
  farmadocPerfil: { findMany: jest.fn() },
  farmadocPermiso: { findMany: jest.fn() },
  farmadocNotificacion: { createMany: jest.fn() },
  usuario: { findMany: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const reportes = require('./reportes.service');
const jobs = require('./jobs.service');

beforeEach(() => {
  jest.clearAllMocks();
  prisma.farmadocNotificacion.createMany.mockResolvedValue({ count: 1 });
});

describe('reportes.dashboard (HU5.1)', () => {
  beforeEach(() => {
    prisma.farmadocDepartamento.findMany.mockResolvedValue([{ id: 1, nombre: 'La Paz' }, { id: 2, nombre: 'Oruro' }]);
    prisma.farmadocSucursal.findMany.mockResolvedValue([
      { id: 10, nombre: 'A', departamentoId: 1 }, { id: 11, nombre: 'B', departamentoId: 1 },
      { id: 12, nombre: 'C', departamentoId: 2 }, { id: 13, nombre: 'Huérfana', departamentoId: 99 },
    ]);
    prisma.farmadocMovimiento.findMany.mockResolvedValue([{ sucursalId: 10, estado: 'validado' }, { sucursalId: 11, estado: 'borrador' }]);
  });

  it('antes del cierre: enviado/validado = enviado, el resto pendiente', async () => {
    const r = await reportes.dashboard({ mes: 9, anio: 2026 }, new Date(2026, 8, 15));
    expect(r.ya_paso_el_cierre).toBe(false);
    expect(r.totales).toEqual({ enviado: 1, pendiente: 2, atrasado: 0 });
  });

  it('después del cierre lo no enviado pasa a atrasado; ignora sucursales de departamentos inactivos', async () => {
    const r = await reportes.dashboard({ mes: 9, anio: 2026 }, new Date(2026, 9, 2));
    expect(r.totales).toEqual({ enviado: 1, pendiente: 0, atrasado: 2 });
    expect(r.departamentos.find((d) => d.fdd_nombre === 'La Paz')).toMatchObject({ enviado: 1, atrasado: 1 });
    expect(r.sucursales.some((s) => s.fds_nombre === 'Huérfana')).toBe(false);
  });

  it('filtra por departamento y por sucursal', async () => {
    const r = await reportes.dashboard({ mes: 9, anio: 2026, departamentoId: '1', sucursalId: '11' }, new Date(2026, 9, 2));
    expect(r.sucursales.map((s) => s.fds_id)).toEqual([11]);
    expect(r.detalle_departamento).toEqual({ enviado: 1, pendiente: 0, atrasado: 1 });
  });
});

describe('reportes.exportarCsv (HU5.2)', () => {
  it('sólo exporta VALIDADOS, con BOM UTF-8, escapando comas y comillas', async () => {
    prisma.farmadocMovimiento.findMany.mockResolvedValue([
      { mes: 9, anio: 2026, fechaEnvio: new Date(2026, 8, 20, 10, 0, 0), validadoEn: new Date(2026, 8, 21, 8, 30, 0),
        sucursal: { nombre: 'Sucursal "Centro", Sur', departamento: { nombre: 'Potosí' } } },
    ]);
    const r = await reportes.exportarCsv({ mes: 9, anio: 2026 }, new Date(2026, 9, 5));
    expect(prisma.farmadocMovimiento.findMany.mock.calls[0][0].where).toMatchObject({ estado: 'validado', mes: 9, anio: 2026 });
    expect(r.nombreArchivo).toBe('reporte_validados_2026_9.csv');
    expect(r.contenido.startsWith('\uFEFFDepartamento,Sucursal,Período')).toBe(true);
    expect(r.contenido).toContain('Potosí,"Sucursal ""Centro"", Sur",Septiembre 2026,2026-09-20 10:00:00,2026-09-21 08:30:00');
  });
});

describe('jobs.recordatorioCierre (HU4.4)', () => {
  it('no actúa si faltan más de 5 días para el cierre', async () => {
    const r = await jobs.recordatorioCierre({ hoy: new Date(2026, 8, 10) });
    expect(r.omitido).toBe(true);
    expect(prisma.farmadocSucursal.findMany).not.toHaveBeenCalled();
  });

  it('avisa a los encargados de sucursales sin envío, deduplicando por tipo+período', async () => {
    prisma.farmadocSucursal.findMany.mockResolvedValue([{ id: 4, nombre: 'Santa Cruz' }, { id: 5, nombre: 'Potosí' }]);
    prisma.farmadocPerfil.findMany.mockImplementation(({ where }) => Promise.resolve(where.sucursalId === 4 ? [{ usuarioId: 27 }, { usuarioId: 28 }] : []));
    const r = await jobs.recordatorioCierre({ hoy: new Date(2026, 8, 27) });
    expect(prisma.farmadocSucursal.findMany.mock.calls[0][0].where.movimientos).toEqual({ none: { mes: 9, anio: 2026, estado: { in: ['enviado', 'validado'] } } });
    expect(r).toMatchObject({ diasRestantes: 3, creadas: 2, sinEncargado: ['Potosí'] });
    const dato = prisma.farmadocNotificacion.createMany.mock.calls[0][0];
    expect(dato.skipDuplicates).toBe(true);
    expect(dato.data[0]).toMatchObject({ tipo: 'recordatorio_cierre', periodoMes: 9, periodoAnio: 2026 });
    expect(dato.data[0].mensaje).toContain('Faltan 3 día(s) para el cierre de septiembre');
  });

  it('cuenta sólo las notificaciones realmente nuevas (las duplicadas no suman)', async () => {
    prisma.farmadocSucursal.findMany.mockResolvedValue([{ id: 4, nombre: 'Santa Cruz' }]);
    prisma.farmadocPerfil.findMany.mockResolvedValue([{ usuarioId: 27 }]);
    prisma.farmadocNotificacion.createMany.mockResolvedValue({ count: 0 });
    expect((await jobs.recordatorioCierre({ hoy: new Date(2026, 8, 28) })).creadas).toBe(0);
  });
});

describe('jobs.alertaAtrasados (HU6.2)', () => {
  it('separa las notificaciones del director por sede sin mezclar sucursales', async () => {
    prisma.farmadocSucursal.findMany.mockResolvedValue([
      { id: 4, nombre: 'Sucursal Santa Cruz', sedeId: 20 }, { id: 5, nombre: 'Sucursal Potosí', sedeId: 22 },
    ]);
    prisma.farmadocPermiso.findMany.mockResolvedValue([{ rolId: 1 }]);
    prisma.usuario.findMany.mockResolvedValue([{ id: 1001 }]);
    prisma.farmadocPerfil.findMany.mockResolvedValue([]);
    await jobs.alertaAtrasados({ hoy: new Date(2026, 9, 3) });
    const notificaciones = prisma.farmadocNotificacion.createMany.mock.calls.map(c => c[0].data[0]);
    expect(notificaciones).toHaveLength(2);
    expect(notificaciones.find(n => n.sedeId === 20).mensaje).toContain('Sucursal Santa Cruz');
    expect(notificaciones.find(n => n.sedeId === 20).mensaje).not.toContain('Potosí');
    expect(notificaciones.find(n => n.sedeId === 22).mensaje).not.toContain('Santa Cruz');
  });
  it('revisa siempre el MES ANTERIOR (en enero, diciembre del año previo)', async () => {
    prisma.farmadocSucursal.findMany.mockResolvedValue([]);
    const r = await jobs.alertaAtrasados({ hoy: new Date(2027, 0, 8) });
    expect(r).toMatchObject({ mes: 12, anio: 2026 });
  });

  it('una notificación consolidada por director + una por encargado de cada sucursal atrasada', async () => {
    prisma.farmadocSucursal.findMany.mockResolvedValue([{ id: 4, nombre: 'Santa Cruz' }, { id: 5, nombre: 'Potosí' }]);
    prisma.farmadocPermiso.findMany.mockResolvedValue([{ rolId: 8 }, { rolId: 8 }, { rolId: 1 }]);
    prisma.usuario.findMany.mockResolvedValue([{ id: 1001 }, { id: 1100 }]);
    prisma.farmadocPerfil.findMany.mockImplementation(({ where }) => Promise.resolve(where.sucursalId === 4 ? [{ usuarioId: 27 }] : []));
    const r = await jobs.alertaAtrasados({ hoy: new Date(2026, 9, 3) });
    expect(prisma.usuario.findMany.mock.calls[0][0].where.rolId.in.sort()).toEqual([1, 8]);
    const tipos = prisma.farmadocNotificacion.createMany.mock.calls.map((c) => c[0].data[0].tipo);
    expect(tipos.filter((t) => t === 'alerta_atraso_director')).toHaveLength(2);
    expect(tipos.filter((t) => t === 'alerta_atraso_encargado')).toHaveLength(1);
    const msgDirector = prisma.farmadocNotificacion.createMany.mock.calls[0][0].data[0].mensaje;
    expect(msgDirector).toContain('Estas sucursales no enviaron su movimiento de septiembre');
    expect(msgDirector).toContain('Santa Cruz, Potosí');
    expect(r.creadas).toBe(3);
  });

  it('si ningún rol puede validar, lo informa y no falla', async () => {
    prisma.farmadocSucursal.findMany.mockResolvedValue([{ id: 4, nombre: 'Santa Cruz' }]);
    prisma.farmadocPermiso.findMany.mockResolvedValue([]);
    prisma.farmadocPerfil.findMany.mockResolvedValue([]);
    expect((await jobs.alertaAtrasados({ hoy: new Date(2026, 9, 3) })).sinDirectores).toBe(true);
  });
});
