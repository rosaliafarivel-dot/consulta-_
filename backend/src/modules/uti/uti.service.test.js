jest.mock('../../config/prisma-client', () => ({
  camaUti: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  equipoUti: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./uti.service');

describe('uti.service', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('crearCama', () => {
    it('rechaza sin número', async () => {
      await expect(service.crearCama({ sector: 'A' })).rejects.toMatchObject({ status: 400, code: 'numero_requerido' });
    });

    it('rechaza un estado fuera de la whitelist', async () => {
      await expect(service.crearCama({ numero: '1', sector: 'A', estado: 'inventado' }))
        .rejects.toMatchObject({ status: 400, code: 'estado_invalido' });
    });

    it('rechaza con 409 si ya existe una cama activa con el mismo número', async () => {
      prisma.camaUti.findFirst.mockResolvedValue({ id: 1, numero: '1' });
      await expect(service.crearCama({ numero: '1', sector: 'A' })).rejects.toMatchObject({ status: 409, code: 'numero_duplicado' });
      expect(prisma.camaUti.create).not.toHaveBeenCalled();
    });

    it('crea la cama cuando los datos son válidos y el número no está en uso', async () => {
      prisma.camaUti.findFirst.mockResolvedValue(null);
      prisma.camaUti.create.mockResolvedValue({ id: 2, numero: '2', sector: 'A', estado: 'disponible', eliminado: false });
      const resultado = await service.crearCama({ numero: '2', sector: 'A' });
      expect(resultado.id).toBe(2);
      expect(resultado.estado).toBe('disponible');
    });
  });

  describe('eliminarCama', () => {
    it('rechaza con 404 si la cama no existe', async () => {
      prisma.camaUti.findUnique.mockResolvedValue(null);
      await expect(service.eliminarCama(1)).rejects.toMatchObject({ status: 404 });
    });

    it('rechaza con 409 si la cama está ocupada — nunca se elimina una cama con paciente', async () => {
      prisma.camaUti.findUnique.mockResolvedValue({ id: 1, estado: 'ocupada' });
      await expect(service.eliminarCama(1)).rejects.toMatchObject({ status: 409, code: 'cama_ocupada' });
      expect(prisma.camaUti.update).not.toHaveBeenCalled();
    });

    it('hace baja lógica (eliminado: true) cuando la cama está libre', async () => {
      prisma.camaUti.findUnique.mockResolvedValue({ id: 1, estado: 'disponible' });
      prisma.camaUti.update.mockResolvedValue({ id: 1, estado: 'disponible', eliminado: true });
      const resultado = await service.eliminarCama(1);
      expect(prisma.camaUti.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { eliminado: true } });
      expect(resultado.eliminado).toBe(true);
    });
  });

  describe('admitirPaciente', () => {
    it('rechaza si la cama no está disponible', async () => {
      prisma.camaUti.findUnique.mockResolvedValue({ id: 1, estado: 'ocupada' });
      await expect(service.admitirPaciente(1, { paciente: 'Juan' })).rejects.toMatchObject({ status: 409, code: 'cama_ocupada' });
    });
  });
});
