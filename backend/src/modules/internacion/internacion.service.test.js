const mockTx = {
  cama: { updateMany: jest.fn(), update: jest.fn() },
  pacienteInternado: { create: jest.fn() },
  pacienteObservacion: { update: jest.fn() },
};

jest.mock('../../config/prisma-client', () => ({
  cama: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  pacienteInternado: { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  solicitudAlta: { findUnique: jest.fn(), update: jest.fn() },
  evolucionMedica: { create: jest.fn() },
  $transaction: jest.fn(),
}));
jest.mock('../hl7/hl7.service', () => ({ generarAdtA01Internacion: jest.fn(() => Promise.resolve()) }));

const prisma = require('../../config/prisma-client');
const service = require('./internacion.service');

describe('internacion.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // $transaction(callback) delega en el mockTx compartido, igual que la implementación real con tx.<modelo>
    prisma.$transaction.mockImplementation((arg) => {
      if (typeof arg === 'function') return arg(mockTx);
      return Promise.all(arg);
    });
  });

  describe('crearDesdeEmergencia — condición de carrera en la cama', () => {
    it('rechaza con 404 si la cama no existe', async () => {
      prisma.cama.findUnique.mockResolvedValue(null);
      await expect(service.crearDesdeEmergencia({ camaId: 1 })).rejects.toMatchObject({ status: 404, code: 'cama_no_encontrada' });
    });

    it('rechaza con 409 si la actualización atómica no afecta ninguna fila (otra admisión ganó la carrera)', async () => {
      prisma.cama.findUnique.mockResolvedValue({ id: 1, estado: 'disponible', numero: 'A-1', servicio: 'Medicina' });
      mockTx.cama.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.crearDesdeEmergencia({ camaId: 1, nombre: 'Juan', ci: '123' }))
        .rejects.toMatchObject({ status: 409, code: 'cama_ocupada' });
      expect(mockTx.pacienteInternado.create).not.toHaveBeenCalled();
    });

    it('admite al paciente cuando la reserva atómica de la cama tiene éxito', async () => {
      prisma.cama.findUnique.mockResolvedValue({ id: 1, estado: 'disponible', numero: 'A-1', servicio: 'Medicina' });
      mockTx.cama.updateMany.mockResolvedValue({ count: 1 });
      mockTx.pacienteInternado.create.mockResolvedValue({ id: 10, estado: 'activa', fechaIngreso: new Date() });
      const resultado = await service.crearDesdeEmergencia({ camaId: 1, nombre: 'Juan', ci: '123' });
      expect(mockTx.cama.updateMany).toHaveBeenCalledWith({ where: { id: 1, estado: 'disponible' }, data: { estado: 'ocupada' } });
      expect(resultado.id).toBe(10);
    });
  });

  describe('crearIngresoDirecto — misma protección que crearDesdeEmergencia', () => {
    it('rechaza con 409 si la cama ya no está disponible', async () => {
      prisma.cama.findUnique.mockResolvedValue({ id: 2, estado: 'disponible', numero: 'B-1', servicio: 'Cirugía' });
      mockTx.cama.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.crearIngresoDirecto({ camaId: 2, nombre: 'Ana', ci: '456' }))
        .rejects.toMatchObject({ status: 409, code: 'cama_ocupada' });
    });
  });

  describe('procesarAlta — nunca deja una cama ocupada para siempre', () => {
    it('rechaza si la solicitud ya fue procesada', async () => {
      prisma.solicitudAlta.findUnique.mockResolvedValue({ id: 1, estadoAlta: 'procesada' });
      await expect(service.procesarAlta(1, {})).rejects.toMatchObject({ status: 409, code: 'ya_procesada' });
    });

    it('libera la cama por camaId (FK directa) cuando está disponible, sin necesitar resolución secundaria', async () => {
      prisma.solicitudAlta.findUnique.mockResolvedValue({ id: 1, estadoAlta: 'pendiente', pacienteId: 7, ci: '1', cama: 'A-1' });
      prisma.pacienteInternado.findUnique.mockResolvedValue({ id: 7, nombre: 'Juan', camaId: 5, cama: 'A-1' });
      prisma.solicitudAlta.update.mockReturnValue(Promise.resolve({ id: 1, estadoAlta: 'procesada', fechaIngreso: new Date() }));
      prisma.pacienteInternado.update.mockReturnValue(Promise.resolve({}));
      prisma.cama.update.mockReturnValue(Promise.resolve({}));
      const resultado = await service.procesarAlta(1, { tipoAlta: 'alta_medica' });
      expect(prisma.cama.update).toHaveBeenCalledWith({ where: { id: 5 }, data: { estado: 'disponible' } });
      expect(prisma.cama.findFirst).not.toHaveBeenCalled();
      expect(resultado.advertencias).toBeUndefined();
    });

    it('si no hay camaId y la resolución secundaria también falla, completa el alta igual y devuelve advertencias en vez de fallar en silencio', async () => {
      prisma.solicitudAlta.findUnique.mockResolvedValue({ id: 2, estadoAlta: 'pendiente', pacienteId: 8, ci: '2', cama: 'Z-9' });
      prisma.pacienteInternado.findUnique.mockResolvedValue({ id: 8, nombre: 'Ana', camaId: null, cama: 'Z-9' });
      prisma.cama.findFirst.mockResolvedValue(null); // no se pudo resolver la cama por número
      prisma.solicitudAlta.update.mockReturnValue(Promise.resolve({ id: 2, estadoAlta: 'procesada', fechaIngreso: new Date() }));
      prisma.pacienteInternado.update.mockReturnValue(Promise.resolve({}));
      const resultado = await service.procesarAlta(2, { tipoAlta: 'alta_medica' });
      expect(prisma.cama.update).not.toHaveBeenCalled();
      expect(resultado.advertencias).toEqual(expect.arrayContaining([expect.stringContaining('Ana')]));
    });
  });

  describe('crearEvolucion', () => {
    it('rechaza con 404 si el paciente internado no existe', async () => {
      prisma.pacienteInternado.findUnique.mockResolvedValue(null);
      await expect(service.crearEvolucion({ pacienteId: 99, subjetivo: 'x' })).rejects.toMatchObject({ status: 404, code: 'paciente_no_encontrado' });
    });

    it('persiste la nota de evolución real (antes era fake-save)', async () => {
      prisma.pacienteInternado.findUnique.mockResolvedValue({ id: 1, medico: 'Dr. X' });
      prisma.evolucionMedica.create.mockResolvedValue({ id: 3, pacienteId: 1, fecha: new Date(), hora: '10:00', medico: 'Dr. X', subjetivo: 'ok', objetivo: null, plan: null });
      const resultado = await service.crearEvolucion({ pacienteId: 1, subjetivo: 'ok' });
      expect(prisma.evolucionMedica.create).toHaveBeenCalled();
      expect(resultado.id).toBe(3);
    });
  });
});
