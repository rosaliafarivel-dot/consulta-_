jest.mock('../../config/prisma-client', () => ({
  farmadocDepartamento: { findFirst: jest.fn(), update: jest.fn() },
  farmadocSucursal: { count: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  farmadocPermiso: { findMany: jest.fn() },
  farmadocPerfil: { findUnique: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const org = require('./organizacion.service');
const { permisosDeRol, cargarContexto, requierePermiso } = require('./farmadoc.permisos');

beforeEach(() => jest.clearAllMocks());

describe('organizacion.service — reglas de baja', () => {
  it('no se da de baja un departamento con sucursales activas', async () => {
    prisma.farmadocSucursal.count.mockResolvedValue(2);
    await expect(org.cambiarEstadoDepartamento(4, false)).rejects.toMatchObject({ status: 409, code: 'departamento_con_sucursales' });
    expect(prisma.farmadocDepartamento.update).not.toHaveBeenCalled();
  });

  it('no se desactiva la única sucursal activa de su departamento', async () => {
    prisma.farmadocSucursal.findUnique.mockResolvedValue({ id: 3, departamentoId: 6 });
    prisma.farmadocSucursal.count.mockResolvedValue(1);
    await expect(org.cambiarEstadoSucursal(3, false)).rejects.toMatchObject({ status: 409, code: 'ultima_sucursal_activa' });
  });

  it('sí se desactiva si quedan otras activas, y siempre se puede reactivar', async () => {
    prisma.farmadocSucursal.findUnique.mockResolvedValue({ id: 3, departamentoId: 6 });
    prisma.farmadocSucursal.count.mockResolvedValue(2);
    prisma.farmadocSucursal.update.mockResolvedValue({ id: 3, nombre: 'X', departamentoId: 6, activo: false });
    await expect(org.cambiarEstadoSucursal(3, false)).resolves.toMatchObject({ fds_activo: false });
    prisma.farmadocSucursal.count.mockClear();
    prisma.farmadocSucursal.update.mockResolvedValue({ id: 3, nombre: 'X', departamentoId: 6, activo: true });
    await org.cambiarEstadoSucursal(3, true);
    expect(prisma.farmadocSucursal.count).not.toHaveBeenCalled();
  });

  it('el departamento elegido para una sucursal debe existir y estar activo', async () => {
    prisma.farmadocDepartamento.findFirst.mockResolvedValue(null);
    await expect(org.crearSucursal({ fds_nombre: 'N', fds_departamento_id: 9 })).rejects.toMatchObject({ code: 'departamento_invalido' });
    await expect(org.crearSucursal({ fds_nombre: ' ', fds_departamento_id: 9 })).rejects.toMatchObject({ code: 'datos_invalidos' });
  });
});

describe('farmadoc.permisos', () => {
  it('admin tiene todo; otros roles leen su matriz; lo no definido queda denegado', async () => {
    const admin = await permisosDeRol(1, 'admin');
    expect(admin.movimientos).toEqual({ ver: true, crear: true, editar: true, eliminar: true });
    prisma.farmadocPermiso.findMany.mockResolvedValue([{ modulo: 'movimientos', ver: true, crear: true, editar: false, eliminar: false }]);
    const farm = await permisosDeRol(4, 'farmaceutico');
    expect(farm.movimientos).toEqual({ ver: true, crear: true, editar: false, eliminar: false });
    expect(farm.reportes).toEqual({ ver: false, crear: false, editar: false, eliminar: false });
  });

  it('"ver todas las sucursales" = permiso eliminar sobre movimientos (regla original)', async () => {
    prisma.farmadocPermiso.findMany.mockResolvedValue([{ modulo: 'movimientos', ver: true, crear: true, editar: true, eliminar: true }]);
    prisma.farmadocPerfil.findUnique.mockResolvedValue({ sucursalId: null, debeCambiarPassword: false });
    const req = { usuario: { id: 5, rolId: 8, rolCodigo: 'supervisor_farmacia' } };
    await new Promise((ok) => cargarContexto(req, {}, ok));
    expect(req.farmadoc.verTodos).toBe(true);
    expect(req.farmadoc.sucursalId).toBeNull();
  });

  it('requierePermiso responde 403 si el rol no tiene la acción', () => {
    const next = jest.fn();
    requierePermiso('reportes', 'ver')({ farmadoc: { permisos: { reportes: { ver: false } } } }, {}, next);
    expect(next.mock.calls[0][0]).toMatchObject({ status: 403 });
    const ok = jest.fn();
    requierePermiso('reportes', 'ver')({ farmadoc: { permisos: { reportes: { ver: true } } } }, {}, ok);
    expect(ok).toHaveBeenCalledWith();
  });
});
