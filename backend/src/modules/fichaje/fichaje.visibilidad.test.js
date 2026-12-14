jest.mock('../../config/prisma-client', () => ({
  modulo: { findMany: jest.fn(), findFirst: jest.fn() },
  usuarioModulo: { findMany: jest.fn() },
  itemMenu: { findMany: jest.fn() },
  usuario: { findUnique: jest.fn() },
  reserva: { updateMany: jest.fn(), findMany: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const { menusPermitidos } = require('./fichaje.acceso');
const fichajeService = require('./fichaje.service');

describe('Módulo nativo de Fichaje (mdl_id = 41)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.modulo.findFirst.mockResolvedValue({ id: 41 });
  });

  test('menusPermitidos respeta RBAC normal y devuelve los menús para roles autorizados', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ estado: 'activo', rolId: 1 });
    prisma.modulo.findMany.mockResolvedValue([
      {
        id: 41,
        nombre: 'Fichaje',
        descripcion: 'Turnos y atención ambulatoria',
        icono: 'clipboard-outline',
        ruta: '/fichaje',
        orden: 2,
        color: '#00897B',
        grupo: 'EMR',
        activo: true,
        moduloRoles: [{ rolId: 1 }],
      },
    ]);
    prisma.usuarioModulo.findMany.mockResolvedValue([]);
    prisma.itemMenu.findMany.mockResolvedValue([
      { id: 4101, moduloId: 41, nombre: 'Fichaje y turnos', icono: 'ticket-outline', ruta: '/fichaje/turnos', padreId: null, orden: 1, activo: true, grupo: null },
      { id: 4102, moduloId: 41, nombre: 'Signos vitales', icono: 'pulse-outline', ruta: '/fichaje/signos-vitales', padreId: null, orden: 2, activo: true, grupo: null },
      { id: 4103, moduloId: 41, nombre: 'Consultorios', icono: 'medical-outline', ruta: '/fichaje/consultorios', padreId: null, orden: 3, activo: true, grupo: null },
    ]);

    const menus = await menusPermitidos({ id: 1, rolId: 1, rolCodigo: 'admin' });
    expect(menus).toHaveLength(3);
    expect(menus[0].mns_ruta).toBe('/fichaje/turnos');
  });

  test('menusPermitidos bloquea roles sin acceso al módulo 41', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ estado: 'activo', rolId: 7 });
    prisma.modulo.findMany.mockResolvedValue([
      {
        id: 41,
        nombre: 'Fichaje',
        ruta: '/fichaje',
        activo: true,
        moduloRoles: [{ rolId: 1 }, { rolId: 2 }],
      },
    ]);
    prisma.usuarioModulo.findMany.mockResolvedValue([]);

    const menus = await menusPermitidos({ id: 22, rolId: 7, rolCodigo: 'laboratorista' });
    expect(menus).toEqual([]);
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
