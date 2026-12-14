jest.mock('../../config/prisma-client', () => ({
  modulo: { findMany: jest.fn(), findFirst: jest.fn() },
  usuarioModulo: { findMany: jest.fn() },
  itemMenu: { findMany: jest.fn() },
  usuario: { findUnique: jest.fn() },
  reserva: { updateMany: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const modulosService = require('../modulos/modulos.service');
const { menusPermitidos } = require('./fichaje.acceso');
const fichajeService = require('./fichaje.service');

describe('Visibilidad global y operación de Fichaje', () => {
  const admin = { id: 99, rolId: 1, rolCodigo: 'admin' };
  const fichaje = { id: 43, ruta: '/fichaje', grupo: 'EMR', orden: 2, moduloRoles: [{ rolId: 1 }] };
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.modulo.findMany.mockResolvedValue([
      { ...fichaje, id: 2, ruta: '/afiliacion', orden: 1 },
      { ...fichaje, id: 40, ruta: '/subsidios' },
      fichaje,
    ]);
    prisma.usuario.findUnique.mockResolvedValue({ estado: 'activo', rolId: 1 });
    prisma.usuarioModulo.findMany.mockResolvedValue([]);
  });

  test('Fichaje aparece después de Afiliación sin sustituir Subsidios', async () => {
    const resultado = await modulosService.listarModulos({ rolId: 1, usuarioId: 99 });
    expect(resultado.map(m => m.mdl_ruta)).toEqual(['/afiliacion', '/fichaje', '/subsidios']);
    expect(resultado.map(m => m.mdl_id)).toEqual([2, 43, 40]);
  });

  test('no inventa accesos si falta el módulo o el usuario lo tiene denegado', async () => {
    prisma.modulo.findMany.mockResolvedValueOnce([]);
    expect(await menusPermitidos(admin)).toEqual([]);
    prisma.usuarioModulo.findMany.mockResolvedValue([{ moduloId: 43, permitido: false }]);
    expect(await menusPermitidos(admin)).toEqual([]);
    expect(prisma.itemMenu.findMany).not.toHaveBeenCalled();
  });

  test('devuelve únicamente las secciones habilitadas para el rol', async () => {
    prisma.itemMenu.findMany.mockResolvedValue([{ moduloId: 43, ruta: '/fichaje/turnos' }]);
    const menus = await menusPermitidos(admin);
    expect(menus.map(m => m.mns_ruta)).toEqual(['/fichaje/turnos']);
    expect(prisma.itemMenu.findMany.mock.calls[0][0].where.moduloId).toBe(43);
    expect(await menusPermitidos({ ...admin, rolId: 13 })).toEqual([]);
  });

  test('las colas clínicas requieren también el acceso correspondiente en Consulta Externa', async () => {
    prisma.itemMenu.findMany.mockResolvedValue([
      { ruta: '/fichaje/turnos' }, { ruta: '/fichaje/signos-vitales' }, { ruta: '/fichaje/consultorios' },
    ]);
    expect((await menusPermitidos(admin)).map(m => m.mns_ruta)).toEqual(['/fichaje/turnos']);
    prisma.modulo.findMany.mockResolvedValue([fichaje, { ...fichaje, id: 4, ruta: '/consulta-externa' }]);
    prisma.itemMenu.findMany.mockImplementation(({ where }) => where.moduloId === 4
      ? [{ ruta: '/consulta-externa/signos-vitales' }]
      : [{ ruta: '/fichaje/signos-vitales' }, { ruta: '/fichaje/consultorios' }]);
    expect((await menusPermitidos(admin)).map(m => m.mns_ruta)).toEqual(['/fichaje/signos-vitales']);
  });

  test('liberarConsultorio regresa la reserva en consulta a ESPERA_CONSULTORIO', async () => {
    prisma.reserva.updateMany.mockResolvedValue({ count: 1 });

    const res = await fichajeService.liberarConsultorio({ id: 12, sedeId: 3 });

    expect(prisma.reserva.updateMany).toHaveBeenCalledWith({
      where: { sedeId: 3, consultorioId: 12, fichajeEstado: 'EN_CONSULTA' },
      data: { fichajeEstado: 'ESPERA_CONSULTORIO' },
    });
    expect(res).toEqual({ consultorioId: 12, liberados: 1 });
  });
});

describe('Recepción de reservas', () => {
  const contexto = { id: 13, sedeId: 5 };
  const fecha = new Date('2026-12-14T00:00:00Z');
  const reserva = { fecha, hora: '09:00', planificacionId: 7, estado: 'confirmada', fichajeEstado: null, modalidad: 'presencial' };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-12-15T01:00:00Z')); // Sigue siendo el día 14 en La Paz.
  });
  afterEach(() => jest.useRealTimers());

  it.each([['presencial', 'ESPERA_SIGNOS'], ['virtual', 'ESPERA_CONSULTORIO']])(
    'registra la llegada %s sobre la misma reserva de la sede', async (modalidad, fichajeEstado) => {
      prisma.reserva.findFirst.mockResolvedValue({ ...reserva, modalidad });
      prisma.reserva.updateMany.mockResolvedValue({ count: 1 });
      await expect(fichajeService.registrarLlegada(contexto)).resolves.toEqual({ id: 13, fichajeEstado });
      expect(prisma.reserva.updateMany).toHaveBeenCalledWith({
        where: { ...contexto, ...reserva, modalidad }, data: { fichajeEstado },
      });
    }
  );

  it.each([{ estado: 'cancelada' }, { estado: 'atendida' }, { estado: 'no_asistio' },
    { estado: 'pendiente' }, { fichajeEstado: 'ESPERA_SIGNOS' }, { fecha: new Date('2026-12-15') }])(
    'impide el ingreso para %j', async cambios => {
      prisma.reserva.findFirst.mockResolvedValue({ ...reserva, ...cambios });
      await expect(fichajeService.registrarLlegada(contexto)).rejects.toMatchObject({ status: 409 });
      expect(prisma.reserva.updateMany).not.toHaveBeenCalled();
    }
  );

  it('detecta una segunda recepción simultánea', async () => {
    prisma.reserva.findFirst.mockResolvedValue(reserva);
    prisma.reserva.updateMany.mockResolvedValue({ count: 0 });
    await expect(fichajeService.registrarLlegada(contexto)).rejects.toMatchObject({ code: 'reserva_modificada' });
  });
});
