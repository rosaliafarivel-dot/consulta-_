jest.mock('../../config/prisma-client', () => ({
  taller: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./talleres-vehiculo.service');

const tallerBD = (extra = {}) => ({ id: 1, nombre: 'Taller Interno', tipo: 'interno', empresaExterna: null, especialidad: null, telefono: null, estado: 'activo', ...extra });

beforeEach(() => jest.resetAllMocks());

describe('normalizarTaller / regla de empresa', () => {
  test('exige nombre y valida el tipo', () => {
    expect(() => service.normalizarTaller({ tlv_tipo: 'interno' })).toThrow('tlv_nombre es requerido');
    expect(() => service.normalizarTaller({ tlv_nombre: 'X', tlv_tipo: 'mixto' })).toThrow('tipo de taller');
  });
  test('un taller externo exige empresa', () => {
    const d = service.normalizarTaller({ tlv_nombre: 'Andino', tlv_tipo: 'externo' });
    expect(() => service.aplicarReglaEmpresa(d)).toThrow('empresa externa');
    const ok = service.aplicarReglaEmpresa(service.normalizarTaller({ tlv_nombre: 'Andino', tlv_tipo: 'externo', tlv_empresa_externa: 'Andino SRL' }));
    expect(ok.empresaExterna).toBe('Andino SRL');
  });
  test('un taller interno descarta la empresa', () => {
    const d = service.aplicarReglaEmpresa(service.normalizarTaller({ tlv_nombre: 'Interno', tlv_tipo: 'interno', tlv_empresa_externa: 'Sobra' }));
    expect(d.empresaExterna).toBeNull();
  });
});

describe('crear / actualizar', () => {
  test('nace activo aunque se mande otro estado', async () => {
    prisma.taller.create.mockImplementation(async ({ data }) => ({ id: 2, ...data }));
    const r = await service.crear({ tlv_nombre: 'Nuevo', tlv_estado: 'inactivo' });
    expect(prisma.taller.create.mock.calls[0][0].data.estado).toBe('activo');
    expect(r.tlv_estado).toBe('activo');
  });
  test('editar a externo sin empresa -> 400', async () => {
    prisma.taller.findUnique.mockResolvedValue(tallerBD());
    await expect(service.actualizar(1, { tlv_tipo: 'externo' })).rejects.toMatchObject({ status: 400 });
    expect(prisma.taller.update).not.toHaveBeenCalled();
  });
  test('editar un externo existente sin tocar la empresa conserva la regla', async () => {
    prisma.taller.findUnique.mockResolvedValue(tallerBD({ tipo: 'externo', empresaExterna: 'Andino SRL' }));
    prisma.taller.update.mockImplementation(async ({ data }) => tallerBD({ tipo: 'externo', empresaExterna: 'Andino SRL', ...data }));
    await service.actualizar(1, { tlv_telefono: '70000000' });
    expect(prisma.taller.update.mock.calls[0][0].data).toEqual({ telefono: '70000000' });
  });
  test('inexistente -> 404', async () => {
    prisma.taller.findUnique.mockResolvedValue(null);
    await expect(service.actualizar(9, { tlv_nombre: 'x' })).rejects.toMatchObject({ status: 404 });
  });
});

describe('listar', () => {
  test('activos=1 filtra por estado activo', async () => {
    prisma.taller.findMany.mockResolvedValue([]);
    await service.listar({ activos: true });
    expect(prisma.taller.findMany.mock.calls[0][0].where).toEqual({ estado: 'activo' });
  });
});
