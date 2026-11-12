jest.mock('../../config/prisma-client', () => ({
  personalEmpleado: { findUnique: jest.fn(), update: jest.fn() },
}));
const prisma = require('../../config/prisma-client');
const service = require('./rrhh-empleados.service');

describe('Acciones de ficha de personal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.personalEmpleado.findUnique.mockResolvedValue({ id: 7, estado: 'activo' });
    prisma.personalEmpleado.update.mockImplementation(async ({ data }) => ({ id: 7, ...data }));
  });
  test('la consulta incluye contratos, documentos y supervisores', async () => {
    await service.obtener(7);
    expect(prisma.personalEmpleado.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      include: expect.objectContaining({ contratos: expect.any(Object), documentos: expect.any(Object), supervisores: expect.any(Object) }),
    }));
  });
  test.each(['inactivo', 'activo'])('cambia el estado a %s sin sobrescribir los datos personales', async estado => {
    await service.actualizar(7, { estado });
    expect(prisma.personalEmpleado.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 7 }, data: { estado } }));
  });
  test('guarda modalidad de consultoría y monto al editar', async () => {
    await service.actualizar(7, { modalidad: 'CONSULTORIA', monto: '6000' });
    expect(prisma.personalEmpleado.update).toHaveBeenCalledWith(expect.objectContaining({ data: { modalidad: 'CONSULTORIA', monto: 6000 } }));
  });
  test('informa si el empleado ya no existe', async () => {
    prisma.personalEmpleado.findUnique.mockResolvedValue(null);
    await expect(service.actualizar(7, { estado: 'inactivo' })).rejects.toMatchObject({ status: 404 });
    expect(prisma.personalEmpleado.update).not.toHaveBeenCalled();
  });
});
