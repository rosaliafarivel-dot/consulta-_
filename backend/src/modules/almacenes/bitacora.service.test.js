jest.mock('../../config/prisma-client', () => ({
  bitacoraAlmacen: { count: jest.fn(), findMany: jest.fn() },
}));
jest.mock('../../middleware/contexto-solicitud', () => ({ actorActual: jest.fn(() => ({ usuarioId: 5, ip: '10.0.0.7' })) }));

const prisma = require('../../config/prisma-client');
const contexto = require('../../middleware/contexto-solicitud');
const service = require('./bitacora.service');

const fila = (id, extra = {}) => ({
  id, fecha: new Date('2026-10-02T15:00:00Z'), usuarioId: 5, usuario: 'Ana Pérez', accion: 'transferencia.crear', entidad: 'transferencia',
  entidadId: 12, documento: 'TRF-2026-00012', almacenId: 1, resumen: 'x', datos: { a: 1 }, origen: 'integra', ip: '10.0.0.7', ...extra,
});

describe('bitacora.registrar', () => {
  const db = () => ({ bitacoraAlmacen: { create: jest.fn().mockResolvedValue({}) }, usuario: { findUnique: jest.fn() } });

  it('guarda actor, ip y datos; usa el nombre ya conocido sin consultar usuarios', async () => {
    const tx = db();
    await service.registrar(tx, {
      actor: { usuarioId: 5, ip: '10.0.0.7' }, usuario: 'Ana Pérez', accion: 'baja.crear', entidad: 'baja', entidadId: 3,
      documento: 'BAJ-1', almacenId: 1, resumen: 'r', datos: { valor: 10 },
    });
    expect(tx.usuario.findUnique).not.toHaveBeenCalled();
    expect(tx.bitacoraAlmacen.create).toHaveBeenCalledWith({
      data: {
        usuarioId: 5, usuario: 'Ana Pérez', accion: 'baja.crear', entidad: 'baja', entidadId: 3, documento: 'BAJ-1', almacenId: 1,
        resumen: 'r', datos: { valor: 10 }, origen: 'integra', ip: '10.0.0.7',
      },
    });
  });

  it('si no viene el nombre lo busca por el id del actor; sin actor queda «sistema»', async () => {
    const tx = db();
    tx.usuario.findUnique.mockResolvedValue({ nombre: 'Luis', apellido: 'Rojas' });
    await service.registrar(tx, { actor: { usuarioId: 9, ip: '' }, accion: 'a.b', entidad: 'a' });
    expect(tx.bitacoraAlmacen.create.mock.calls[0][0].data).toMatchObject({ usuario: 'Luis Rojas', usuarioId: 9 });
    const tx2 = db();
    await service.registrar(tx2, { accion: 'a.b', entidad: 'a' });
    expect(tx2.bitacoraAlmacen.create.mock.calls[0][0].data).toMatchObject({ usuario: 'sistema', usuarioId: null, ip: '' });
  });

  it('actor() devuelve quién hace la solicitud en curso', () => {
    expect(service.actor()).toEqual({ usuarioId: 5, ip: '10.0.0.7' });
    expect(contexto.actorActual).toHaveBeenCalled();
  });
});

describe('bitacora.listar', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.bitacoraAlmacen.count.mockResolvedValue(120);
    prisma.bitacoraAlmacen.findMany.mockResolvedValue([fila(2), fila(1)]);
  });

  it('pagina, ordena del más reciente al más antiguo y devuelve el total', async () => {
    const r = await service.listar({ pagina: 2, tamano: 50 });
    expect(prisma.bitacoraAlmacen.findMany.mock.calls[0][0]).toMatchObject({ skip: 50, take: 50, orderBy: [{ fecha: 'desc' }, { id: 'desc' }] });
    expect(r).toMatchObject({ total: 120, pagina: 2, tamano: 50, paginas: 3 });
    expect(r.data[0]).toMatchObject({ bta_id: 2, bta_accion: 'transferencia.crear', bta_documento: 'TRF-2026-00012', bta_datos: { a: 1 } });
  });

  it('limita el tamaño de página y corrige valores inválidos', async () => {
    await service.listar({ pagina: -4, tamano: 999999 });
    expect(prisma.bitacoraAlmacen.findMany.mock.calls[0][0]).toMatchObject({ skip: 0, take: service.MAX_POR_PAGINA });
    await service.listar({ tamano: 'abc' });
    expect(prisma.bitacoraAlmacen.findMany.mock.calls[1][0].take).toBe(50);
  });

  it('interpreta las fechas como días de Bolivia (UTC-4)', () => {
    const w = service.construirFiltro({ desde: '2026-10-02', hasta: '2026-10-02' });
    expect(w.fecha.gte.toISOString()).toBe('2026-10-02T04:00:00.000Z');
    expect(w.fecha.lte.toISOString()).toBe('2026-10-03T03:59:59.999Z');
  });

  it('arma los filtros por usuario, acción, entidad, almacén, documento, origen y texto libre', () => {
    const w = service.construirFiltro({ usuario: 'ana', accion: 'baja.crear', entidad: 'baja', entidadId: '3', almacenId: '1', documento: 'baj-1', origen: 'nsiaf', q: 'vencido' });
    expect(w).toMatchObject({
      usuario: { contains: 'ana', mode: 'insensitive' }, accion: 'baja.crear', entidad: 'baja', entidadId: 3, almacenId: 1,
      documento: { equals: 'baj-1', mode: 'insensitive' }, origen: 'nsiaf',
    });
    expect(w.OR).toHaveLength(3);
  });

  it('rechaza (400) fechas mal formadas y orígenes desconocidos', () => {
    expect(() => service.construirFiltro({ desde: '02/10/2026' })).toThrow(expect.objectContaining({ status: 400 }));
    expect(() => service.construirFiltro({ hasta: '2026-13-45' })).toThrow(expect.objectContaining({ status: 400 }));
    expect(() => service.construirFiltro({ origen: 'otro' })).toThrow(expect.objectContaining({ status: 400 }));
  });

  it('filtros() devuelve los valores distintos para los selectores', async () => {
    prisma.bitacoraAlmacen.findMany
      .mockResolvedValueOnce([{ accion: 'a.b' }, { accion: 'c.d' }])
      .mockResolvedValueOnce([{ entidad: 'baja' }])
      .mockResolvedValueOnce([{ usuario: 'Ana' }, { usuario: '' }]);
    expect(await service.filtros()).toEqual({ acciones: ['a.b', 'c.d'], entidades: ['baja'], usuarios: ['Ana'], origenes: ['integra', 'nsiaf'] });
  });
});
